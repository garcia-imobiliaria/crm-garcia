import JSZip from "jszip";
import { Pool } from "pg";
import { expect, test } from "vitest";

import { criarBanco } from "@crm/database";
import { presente } from "@crm/testing";

import {
	capturarAdministracao,
	wordAdministracao,
	wordAdministracaoBase,
} from "../../src/contratos/administracaoContrato";
import { locacao, pessoa } from "../apoio/contratos";
import { lerParte } from "../apoio/office";

import type { AdministrationData } from "@crm/shared";

const banco = {
	banco: "Banco de teste",
	agencia: "0001",
	conta: "1000-1",
	tipo: "corrente",
	titular: "Pessoa A",
	documento: "99122233344",
};
const exemplo = (): AdministrationData => ({
	...locacao("caucao"),
	locadores: [{ pessoa: pessoa("Pessoa A", "99122233344"), banco: { ...banco } }],
});
test("administração preserva cláusulas e estilos e substitui dados e assinaturas", async () => {
	const dados = exemplo();
	presente(dados.locadores[0], "locador").pessoa.conjuge = pessoa("Pessoa Casada", "99522233344");
	dados.locadores.push({
		pessoa: pessoa("Pessoa D", "99622233344"),
		banco: { ...banco, titular: "Pessoa D" },
	});
	const zip = await JSZip.loadAsync(await wordAdministracao(dados));
	const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
	expect(xml).toContain("Pessoa A");
	expect(xml).toContain("Pessoa Casada");
	expect(xml).toContain("Pessoa D");
	expect(xml).toContain("1.000,00");
	expect(xml).toContain("mil reais");
	expect(xml).toContain("50%");
	expect(xml).toContain("10%");
	expect(xml).not.toContain("nome completo");
	expect(xml).not.toContain("xx por extenso");
	expect(xml).toContain("Banco de teste");
});
test("administração não permite gerar um documento sem dados de repasse", async () => {
	const dados = exemplo();
	presente(dados.locadores[0], "locador").banco = {};
	await expect(wordAdministracao(dados)).rejects.toThrow(/repasse/);
});
test("snapshot fica desativado para venda, temporada e locação sem administração", async () => {
	// Pool sem servidor: qualquer consulta falharia ao conectar.
	const pool = new Pool({ host: "127.0.0.1", port: 1, connectionTimeoutMillis: 100 });
	try {
		const banco = criarBanco(pool);
		expect(
			await capturarAdministracao(banco, { ...locacao(), com_administracao: false }),
		).toBeNull();
		expect(pool.totalCount).toBe(0);
	} finally {
		await pool.end();
	}
});

test("administração base preserva estilos e troca todos os campos por marcadores vermelhos", async () => {
	const z = await JSZip.loadAsync(await wordAdministracaoBase());
	const xml = await lerParte(z, "word/document.xml");
	expect(xml).toContain("[NOME COMPLETO DO PROPRIETÁRIO]");
	expect(xml).toContain("[BANCO]");
	expect(xml).toContain('w:val="FF0000"');
	expect(xml).not.toContain("Caixa Econômica");
	expect(xml).not.toContain("nome completo");
	expect(xml.replaceAll(/<[^>]+>/g, "")).toContain("CLÁUSULA QUARTA");
});

test("minuta ADM mantém dados conhecidos e destaca apenas os campos bancários ausentes", async () => {
	const dados = exemplo();
	presente(dados.locadores[0], "item").banco = { banco: "Banco conhecido" };
	const zip = await JSZip.loadAsync(await wordAdministracao(dados, { minuta: true }));
	const xml = await lerParte(zip, "word/document.xml");
	expect(xml).toContain("Banco conhecido");
	expect(xml).toContain("[AGÊNCIA]");
	expect(xml).toContain("[NÚMERO DA CONTA]");
	expect(xml).toContain('w:val="FF0000"');
	expect(xml).not.toContain("undefined");
	expect(presente(dados.locadores[0], "item").banco).toEqual({ banco: "Banco conhecido" });
});

test("ADM centraliza cabeçalho sem recortar a logo e mantém assinaturas juntas", async () => {
	const z = await JSZip.loadAsync(await wordAdministracao(exemplo()));
	const cabecalho = await lerParte(z, "word/header1.xml");
	expect(cabecalho).toContain('w:line="240"');
	expect(cabecalho).toContain('w:lineRule="auto"');
	const corpo = await lerParte(z, "word/document.xml");
	expect(corpo).toContain('w:header="0"');
	expect(corpo).toContain("w:keepNext");
});

test("ADM qualifica proprietários, separa blocos e usa data e assinaturas da locação", async () => {
	const dados = exemplo();
	Object.assign(presente(dados.locadores[0], "item").pessoa, { telefone: "(83) 99999-1234" });
	Object.assign(presente(dados.locadores[0], "item"), { percentual: "60" });
	dados.locadores.push({ pessoa: pessoa("Pessoa D", "99622233344"), banco, percentual: "40" });
	const zip = await JSZip.loadAsync(await wordAdministracao(dados));
	const xml = await lerParte(zip, "word/document.xml");
	const { DOMParser } = await import("@xmldom/xmldom");
	const documentoXml = new DOMParser().parseFromString(xml, "text/xml");
	const NAMESPACE_WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
	const paragrafos = Array.from(documentoXml.getElementsByTagNameNS(NAMESPACE_WORD, "p"));
	for (const text of [
		"Estado civil: solteira",
		"Profissão: professora",
		"Endereço: Rua de Teste, 10",
		"Telefone: (83) 99999-1234",
		"Forma de repasse: Transferência bancária",
		"Banco: Banco de teste",
	]) {
		const encontrado = presente(
			paragrafos.find((encontrado) => encontrado.textContent === text),
			"item",
		);
		expect(encontrado, text).toBeDefined();
		const runs = Array.from(encontrado.getElementsByTagNameNS(NAMESPACE_WORD, "r"));
		expect(runs[0]?.textContent).toBe(`${text.split(":")[0] ?? ""}: `);
		expect(
			runs[0]
				?.getElementsByTagNameNS(NAMESPACE_WORD, "b")[0]
				?.getAttributeNS(NAMESPACE_WORD, "val"),
		).toBe("0");
		expect(
			runs[1]
				?.getElementsByTagNameNS(NAMESPACE_WORD, "b")[0]
				?.getAttributeNS(NAMESPACE_WORD, "val"),
		).toBe("1");
	}
	expect(xml).toContain("Pessoa A - 60%");
	expect(xml).toContain("Pessoa D - 40%");
	const date = presente(
		paragrafos.find((paragrafo) => paragrafo.textContent === "João Pessoa, 20 de maio de 2026."),
		"item",
	);
	expect(date).toBeDefined();
	expect(
		date.getElementsByTagNameNS(NAMESPACE_WORD, "jc")[0]?.getAttributeNS(NAMESPACE_WORD, "val"),
	).toBe("right");
	expect(
		date.getElementsByTagNameNS(NAMESPACE_WORD, "b")[0]?.getAttributeNS(NAMESPACE_WORD, "val"),
	).toBe("1");
	expect(documentoXml.getElementsByTagNameNS(NAMESPACE_WORD, "pict")).toHaveLength(0);
	const agencia = presente(
		paragrafos.find((paragrafo) =>
			paragrafo.textContent?.startsWith("Garcia Negócios Imobiliários"),
		),
		"item",
	);
	expect(
		agencia
			.getElementsByTagNameNS(NAMESPACE_WORD, "rFonts")[0]
			?.getAttributeNS(NAMESPACE_WORD, "ascii"),
	).toBe("Arial Narrow");
	expect(xml).toContain("Testemunhas:");
	const owner = presente(
		paragrafos.find((paragrafo) => paragrafo.textContent === "Nome: Pessoa D"),
		"item",
	);
	expect(
		owner
			.getElementsByTagNameNS(NAMESPACE_WORD, "spacing")[0]
			?.getAttributeNS(NAMESPACE_WORD, "before"),
	).toBe("240");
});

test("repasse Pix omite banco e conta; dinheiro não exige cadastro bancário", async () => {
	const dados = exemplo();
	Object.assign(presente(dados.locadores[0], "item").banco, { repasse_metodo: "pix" });
	presente(dados.locadores[0], "item").banco = {
		...banco,
		repasse_metodo: "pix",
		pix: "financeiro@example.com",
		pix_tipo: "email",
	};
	const xml = await lerParte(
		await JSZip.loadAsync(await wordAdministracao(dados)),
		"word/document.xml",
	);
	expect(xml.replaceAll(/<[^>]+>/g, "")).toContain("Chave Pix: financeiro@example.com");
	expect(xml).not.toContain("Banco de teste");
	expect(xml).not.toContain("1000-1");
	presente(dados.locadores[0], "item").banco = { repasse_metodo: "pix" };
	await expect(wordAdministracao(dados)).rejects.toThrow(/Pix/);
	const draft = await lerParte(
		await JSZip.loadAsync(await wordAdministracao(dados, { minuta: true })),
		"word/document.xml",
	);
	expect(draft).toContain("[CHAVE PIX]");
	expect(draft).not.toContain("[AGÊNCIA]");
	Object.assign(presente(dados.locadores[0], "item").banco, { repasse_metodo: "dinheiro" });
	const cash = await lerParte(
		await JSZip.loadAsync(await wordAdministracao(dados)),
		"word/document.xml",
	);
	expect(cash.replaceAll(/<[^>]+>/g, "")).toContain("Forma de repasse: Dinheiro");
	expect(cash).not.toContain("[BANCO]");
});

test("ADM usa métodos distintos por contato e reutiliza identidade sem exigir titular duplicado", async () => {
	const dados = exemplo();
	dados.locadores = [
		{
			pessoa: pessoa("Dona Pix", "99122233344"),
			percentual: "50",
			banco: { repasse_metodo: "pix", pix: "dona@example.com" },
		},
		{
			pessoa: pessoa("Dono Banco", "99622233344"),
			percentual: "50",
			banco: {
				repasse_metodo: "transferencia",
				banco: "Banco QA",
				agencia: "001",
				conta: "123-4",
				tipo: "corrente",
			},
		},
	];
	const xml = await lerParte(
		await JSZip.loadAsync(await wordAdministracao(dados)),
		"word/document.xml",
	);
	const text = xml.replaceAll(/<[^>]+>/g, "");
	expect(text).toContain("Dona Pix - 50%Forma de repasse: PixChave Pix: dona@example.com");
	expect(text).toContain("Dono Banco - 50%Forma de repasse: Transferência bancáriaBanco: Banco QA");
	expect(text).not.toContain("Titular:");
	expect(text).not.toContain("[CPF OU CNPJ DO TITULAR]");
	expect(text).toContain("(Testemunha)");
});

test("testemunhas ADM vazias seguem o impresso: linha, papel e CPF sem sublinhados", async () => {
	const dados = exemplo();
	dados.testemunhas = [];
	const xml = await lerParte(
		await JSZip.loadAsync(await wordAdministracao(dados)),
		"word/document.xml",
	);
	const { DOMParser } = await import("@xmldom/xmldom");
	const documentoXml = new DOMParser().parseFromString(xml, "text/xml"),
		NAMESPACE_WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
	const tables = Array.from(documentoXml.getElementsByTagNameNS(NAMESPACE_WORD, "tbl"));
	const last = presente(tables.at(-1), "tabela das testemunhas");
	expect(last.textContent).not.toContain("Nome:");
	expect(last.textContent).not.toContain("___");
	const roles = Array.from(last.getElementsByTagNameNS(NAMESPACE_WORD, "p")).filter(
		(paragrafo) => paragrafo.textContent === "(Testemunha)",
	);
	expect(roles).toHaveLength(2);
	for (const paragrafo of roles)
		expect(
			paragrafo
				.getElementsByTagNameNS(NAMESPACE_WORD, "rFonts")[0]
				?.getAttributeNS(NAMESPACE_WORD, "ascii"),
		).toBe("Times New Roman");
	expect(
		Array.from(last.getElementsByTagNameNS(NAMESPACE_WORD, "p")).filter(
			(paragrafo) => paragrafo.textContent === "CPF:",
		),
	).toHaveLength(2);
	expect(last.getElementsByTagNameNS(NAMESPACE_WORD, "bottom").length).toBeGreaterThanOrEqual(2);
});
