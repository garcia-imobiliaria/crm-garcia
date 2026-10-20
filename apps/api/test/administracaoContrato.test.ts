import { expect, test, vi } from "vitest";
import {
	capturarAdministracao,
	wordAdministracao,
	wordAdministracaoBase,
} from "../src/services/administracaoContrato";
import { locacao, pessoa } from "./support/contratos";
import JSZip from "jszip";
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
	const d = exemplo();
	d.locadores[0]!.pessoa.conjuge = pessoa("Pessoa Casada", "99522233344");
	d.locadores.push({
		pessoa: pessoa("Pessoa D", "99622233344"),
		banco: { ...banco, titular: "Pessoa D" },
	});
	const zip = await JSZip.loadAsync(await wordAdministracao(d));
	const xml = await zip.file("word/document.xml")!.async("string");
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
	const d = exemplo();
	d.locadores[0]!.banco = {};
	await expect(wordAdministracao(d)).rejects.toThrow(/repasse/);
});
test("snapshot fica desativado para venda, temporada e locação sem administração", async () => {
	const db = { query: vi.fn() };
	expect(await capturarAdministracao(db, { ...locacao(), com_administracao: false })).toBeNull();
	expect(db.query).not.toHaveBeenCalled();
});

test("administração base preserva estilos e troca todos os campos por marcadores vermelhos", async () => {
	const z = await JSZip.loadAsync(await wordAdministracaoBase());
	const xml = await z.file("word/document.xml")!.async("string");
	expect(xml).toContain("[NOME COMPLETO DO PROPRIETÁRIO]");
	expect(xml).toContain("[BANCO]");
	expect(xml).toContain('w:val="FF0000"');
	expect(xml).not.toContain("Caixa Econômica");
	expect(xml).not.toContain("nome completo");
	expect(xml.replace(/<[^>]+>/g, "")).toContain("CLÁUSULA QUARTA");
});

test("minuta ADM mantém dados conhecidos e destaca apenas os campos bancários ausentes", async () => {
	const d = exemplo();
	d.locadores[0]!.banco = { banco: "Banco conhecido" };
	const zip = await JSZip.loadAsync(await wordAdministracao(d, { minuta: true }));
	const xml = await zip.file("word/document.xml")!.async("string");
	expect(xml).toContain("Banco conhecido");
	expect(xml).toContain("[AGÊNCIA]");
	expect(xml).toContain("[NÚMERO DA CONTA]");
	expect(xml).toContain('w:val="FF0000"');
	expect(xml).not.toContain("undefined");
	expect(d.locadores[0]!.banco).toEqual({ banco: "Banco conhecido" });
});

test("ADM centraliza cabeçalho sem recortar a logo e mantém assinaturas juntas", async () => {
	const z = await JSZip.loadAsync(await wordAdministracao(exemplo()));
	const cabecalho = await z.file("word/header1.xml")!.async("string");
	expect(cabecalho).toContain('w:line="240"');
	expect(cabecalho).toContain('w:lineRule="auto"');
	const corpo = await z.file("word/document.xml")!.async("string");
	expect(corpo).toContain('w:header="0"');
	expect(corpo).toContain("w:keepNext");
});

test("ADM qualifica proprietários, separa blocos e usa data e assinaturas da locação", async () => {
	const d = exemplo();
	Object.assign(d.locadores[0]!.pessoa, { telefone: "(83) 99999-1234" });
	Object.assign(d.locadores[0]!, { percentual: "60" });
	d.locadores.push({ pessoa: pessoa("Pessoa D", "99622233344"), banco, percentual: "40" });
	const zip = await JSZip.loadAsync(await wordAdministracao(d));
	const xml = await zip.file("word/document.xml")!.async("string");
	const { DOMParser } = await import("@xmldom/xmldom");
	const doc = new DOMParser().parseFromString(xml, "text/xml");
	const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
	const ps = Array.from(doc.getElementsByTagNameNS(W, "p"));
	for (const text of [
		"Estado civil: solteira",
		"Profissão: professora",
		"Endereço: Rua de Teste, 10",
		"Telefone: (83) 99999-1234",
		"Forma de repasse: Transferência bancária",
		"Banco: Banco de teste",
	]) {
		const p = ps.find((p) => p.textContent === text)!;
		expect(p, text).toBeDefined();
		const runs = Array.from(p.getElementsByTagNameNS(W, "r"));
		expect(runs[0]?.textContent).toBe((text.split(":")[0] ?? "") + ": ");
		expect(runs[0]?.getElementsByTagNameNS(W, "b")[0]?.getAttributeNS(W, "val")).toBe("0");
		expect(runs[1]?.getElementsByTagNameNS(W, "b")[0]?.getAttributeNS(W, "val")).toBe("1");
	}
	expect(xml).toContain("Pessoa A - 60%");
	expect(xml).toContain("Pessoa D - 40%");
	const date = ps.find((p) => p.textContent === "João Pessoa, 20 de maio de 2026.")!;
	expect(date).toBeDefined();
	expect(date.getElementsByTagNameNS(W, "jc")[0]?.getAttributeNS(W, "val")).toBe("right");
	expect(date.getElementsByTagNameNS(W, "b")[0]?.getAttributeNS(W, "val")).toBe("1");
	expect(doc.getElementsByTagNameNS(W, "pict")).toHaveLength(0);
	const agencia = ps.find((p) => p.textContent?.startsWith("Garcia Negócios Imobiliários"))!;
	expect(agencia.getElementsByTagNameNS(W, "rFonts")[0]?.getAttributeNS(W, "ascii")).toBe(
		"Arial Narrow",
	);
	expect(xml).toContain("Testemunhas:");
	const owner = ps.find((p) => p.textContent === "Nome: Pessoa D")!;
	expect(owner.getElementsByTagNameNS(W, "spacing")[0]?.getAttributeNS(W, "before")).toBe("240");
});

test("repasse Pix omite banco e conta; dinheiro não exige cadastro bancário", async () => {
	const d = exemplo();
	Object.assign(d.locadores[0]!.banco, { repasse_metodo: "pix" });
	d.locadores[0]!.banco = {
		...banco,
		repasse_metodo: "pix",
		pix: "financeiro@example.com",
		pix_tipo: "email",
	};
	const xml = await (
		await JSZip.loadAsync(await wordAdministracao(d))
	)
		.file("word/document.xml")!
		.async("string");
	expect(xml.replace(/<[^>]+>/g, "")).toContain("Chave Pix: financeiro@example.com");
	expect(xml).not.toContain("Banco de teste");
	expect(xml).not.toContain("1000-1");
	d.locadores[0]!.banco = { repasse_metodo: "pix" };
	await expect(wordAdministracao(d)).rejects.toThrow(/Pix/);
	const draft = await (
		await JSZip.loadAsync(await wordAdministracao(d, { minuta: true }))
	)
		.file("word/document.xml")!
		.async("string");
	expect(draft).toContain("[CHAVE PIX]");
	expect(draft).not.toContain("[AGÊNCIA]");
	Object.assign(d.locadores[0]!.banco, { repasse_metodo: "dinheiro" });
	const cash = await (
		await JSZip.loadAsync(await wordAdministracao(d))
	)
		.file("word/document.xml")!
		.async("string");
	expect(cash.replace(/<[^>]+>/g, "")).toContain("Forma de repasse: Dinheiro");
	expect(cash).not.toContain("[BANCO]");
});

test("ADM usa métodos distintos por contato e reutiliza identidade sem exigir titular duplicado", async () => {
	const d = exemplo();
	d.locadores = [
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
	const xml = await (
		await JSZip.loadAsync(await wordAdministracao(d))
	)
		.file("word/document.xml")!
		.async("string");
	const text = xml.replace(/<[^>]+>/g, "");
	expect(text).toContain("Dona Pix - 50%Forma de repasse: PixChave Pix: dona@example.com");
	expect(text).toContain("Dono Banco - 50%Forma de repasse: Transferência bancáriaBanco: Banco QA");
	expect(text).not.toContain("Titular:");
	expect(text).not.toContain("[CPF OU CNPJ DO TITULAR]");
	expect(text).toContain("(Testemunha)");
});

test("testemunhas ADM vazias seguem o impresso: linha, papel e CPF sem sublinhados", async () => {
	const d = exemplo();
	d.testemunhas = [];
	const xml = await (
		await JSZip.loadAsync(await wordAdministracao(d))
	)
		.file("word/document.xml")!
		.async("string");
	const { DOMParser } = await import("@xmldom/xmldom");
	const doc = new DOMParser().parseFromString(xml, "text/xml"),
		W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
	const tables = Array.from(doc.getElementsByTagNameNS(W, "tbl"));
	const last = tables.at(-1)!;
	expect(last.textContent).not.toContain("Nome:");
	expect(last.textContent).not.toContain("___");
	const roles = Array.from(last.getElementsByTagNameNS(W, "p")).filter(
		(p) => p.textContent === "(Testemunha)",
	);
	expect(roles).toHaveLength(2);
	for (const p of roles)
		expect(p.getElementsByTagNameNS(W, "rFonts")[0]?.getAttributeNS(W, "ascii")).toBe(
			"Times New Roman",
		);
	expect(
		Array.from(last.getElementsByTagNameNS(W, "p")).filter((p) => p.textContent === "CPF:"),
	).toHaveLength(2);
	expect(last.getElementsByTagNameNS(W, "bottom").length).toBeGreaterThanOrEqual(2);
});
