import { DOMParser } from "@xmldom/xmldom";
import JSZip from "jszip";
import { expect, test } from "vitest";

import { presente } from "@crm/testing";

import * as documento from "../../src/contratos/documentoContrato";
import { prepararModeloBase } from "../../src/contratos/modeloBaseContrato";
import { renderizar } from "../../src/contratos/preenchimentoDocx";
import { locacao, venda } from "../apoio/contratos";
import { lerParte } from "../apoio/office";

const NAMESPACE_WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/**
 * Reads the body of a generated Word file.
 *
 * @param docx - Generated file.
 *
 * @returns The XML document, its paragraphs' text and the zip.
 */
async function ler(docx: Buffer) {
	const zip = await JSZip.loadAsync(docx);
	const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
	const documento = new DOMParser().parseFromString(xml, "text/xml");
	const paragrafos = Array.from(documento.getElementsByTagNameNS(NAMESPACE_WORD, "p")).map(
		(paragrafo) =>
			Array.from(paragrafo.getElementsByTagNameNS(NAMESPACE_WORD, "t"))
				.map((noTexto) => noTexto.textContent ?? "")
				.join(""),
	);
	return { zip, doc: documento, xml, paragrafos, texto: paragrafos.join("\n") };
}

/**
 * Runs whose text contains a value, with their bold and color.
 *
 * @param documento - Word body.
 * @param trecho - Text to look for.
 *
 * @returns Bold and color of each run with the text.
 */
function runsCom(documento: Document, trecho: string) {
	return Array.from(documento.getElementsByTagNameNS(NAMESPACE_WORD, "r"))
		.filter((run) =>
			Array.from(run.getElementsByTagNameNS(NAMESPACE_WORD, "t")).some((noTexto) =>
				noTexto.textContent?.includes(trecho),
			),
		)
		.map((run) => ({
			negrito:
				run.getElementsByTagNameNS(NAMESPACE_WORD, "b")[0]?.getAttributeNS(NAMESPACE_WORD, "val") ??
				null,
			cor:
				run
					.getElementsByTagNameNS(NAMESPACE_WORD, "color")[0]
					?.getAttributeNS(NAMESPACE_WORD, "val") ?? null,
		}));
}

test("locação preenchida: qualificação, valores em negrito, assinaturas e nada do exemplo", async () => {
	const dados = { ...locacao("fiador"), clausulas: "Cláusula adicional de teste." };
	const { doc, texto, paragrafos } = await ler(await documento.word(dados));
	expect(texto).toContain("I – LOCADORA: Pessoa A, brasileira, solteira, professora");
	expect(texto).toContain("Endereço do Imóvel: Rua Exemplo, 20");
	expect(texto).toContain("R$ 1.000,00 (mil reais)");
	expect(texto).toContain("Cláusula adicional de teste.");
	expect(texto).not.toMatch(/NOME COMPLETO|CPF xxx|sigla rg|valor por extenso/);
	// Assinaturas: locatária e fiadora com documento, testemunhas em branco.
	expect(paragrafos).toContain("Pessoa B (Locatária)");
	expect(paragrafos).toContain("CPF: 992.222.333-36");
	expect(paragrafos).toContain("Pessoa C (Fiadora)");
	expect(paragrafos.filter((paragrafo) => paragrafo === " (Testemunha)")).toHaveLength(2);
	expect(paragrafos).toContain("João Pessoa, 20 de maio de 2026.");
	// A cidade e a data vêm depois das cláusulas e antes das assinaturas.
	const local = paragrafos.indexOf("João Pessoa, 20 de maio de 2026.");
	expect(paragrafos.indexOf("Cláusula adicional de teste.")).toBeLessThan(local);
	expect(paragrafos.indexOf("Pessoa B (Locatária)")).toBeGreaterThan(local);
	expect(runsCom(doc, "R$ 1.000,00 (mil reais)").every((run) => run.negrito === "1")).toBe(true);
	expect(runsCom(doc, "CLÁUSULA PRIMEIRA").every((run) => run.negrito === "1")).toBe(true);
	// Tabelas: administradora, locatária, fiadora e testemunhas.
	expect(doc.getElementsByTagNameNS(NAMESPACE_WORD, "tbl")).toHaveLength(4);
});

test("seguro-fiança e caução usam o modelo e o título de cada garantia", async () => {
	const seguro = await ler(await documento.word(locacao("seguro")));
	expect(seguro.texto).toContain("LOFT SOLUÇÕES FINANCEIRAS S.A.");
	expect(seguro.texto).not.toContain("IV – FIADOR");
	const caucao = await ler(await documento.word(locacao("caucao")));
	expect(caucao.paragrafos[0]).toBe("CONTRATO DE LOCAÇÃO RESIDENCIAL, COM CAUÇÃO");
	expect(caucao.texto).toContain("CLÁUSULA DÉCIMA SÉTIMA: DA CAUÇÃO");
	expect(caucao.texto).toContain("R$ 2.000,00 (dois mil reais)");
});

test("venda de herdeiros: sem bloco da administradora, vendedores e compradores assinam", async () => {
	const { doc, texto, paragrafos } = await ler(await documento.word(venda()));
	expect(texto).toContain("R$ 500.000,00 (quinhentos mil reais)");
	expect(paragrafos).toContain("Pessoa A (Vendedora)");
	expect(paragrafos).toContain("Pessoa B (Compradora)");
	expect(doc.getElementsByTagNameNS(NAMESPACE_WORD, "tbl")).toHaveLength(2);
});

test("modelo base: campos em vermelho e negrito, metadados de autoria limpos", async () => {
	const base = prepararModeloBase("locacao", "fiador");
	const { doc, zip, texto } = await ler(await renderizar(base.conteudo, base.modelo));
	expect(texto).toContain("[NOME COMPLETO DO LOCADOR]");
	// O papel dentro do campo divide o run; cada pedaço do campo fica vermelho e em negrito.
	expect(runsCom(doc, "[NOME COMPLETO DO ")).toContainEqual({ negrito: "1", cor: "FF0000" });
	expect(runsCom(doc, "CLÁUSULA PRIMEIRA")).toContainEqual({ negrito: "1", cor: "000000" });
	const core = (await zip.file("docProps/core.xml")?.async("string")) ?? "";
	expect(core).not.toMatch(/<dc:creator>[^<]+</);
});

test("locação separa parágrafos, destaca data e identifica testemunhas", async () => {
	const { doc, texto } = await ler(await documento.word(locacao("fiador")));
	expect(texto).toContain("Testemunhas:");
	expect(runsCom(doc, "João Pessoa, 20 de maio de 2026.")).toContainEqual({
		negrito: "1",
		cor: "000000",
	});
	const paragrafos = Array.from(doc.getElementsByTagNameNS(NAMESPACE_WORD, "p"));
	const paragrafoAdministradora = paragrafos.find((paragrafoAdministradora) =>
		paragrafoAdministradora.textContent?.includes("Representados por sua administradora:"),
	);
	expect(
		paragrafoAdministradora
			?.getElementsByTagNameNS(NAMESPACE_WORD, "spacing")[0]
			?.getAttributeNS(NAMESPACE_WORD, "after"),
	).toBe("240");
});

test("administradora não herda desenho residual e cabeçalho tem margem", async () => {
	const { doc } = await ler(await documento.word(locacao("fiador")));
	const paragrafos = Array.from(doc.getElementsByTagNameNS(NAMESPACE_WORD, "p"));
	const adm = paragrafos.find((paragrafo) =>
		paragrafo.textContent?.includes("II – ADMINISTRADORA"),
	);
	expect(adm?.getElementsByTagNameNS(NAMESPACE_WORD, "drawing")).toHaveLength(0);
	for (const margens of Array.from(doc.getElementsByTagNameNS(NAMESPACE_WORD, "pgMar")))
		expect(Number(margens.getAttributeNS(NAMESPACE_WORD, "header"))).toBe(0);
});

test("locação usa uma seção para repetir cabeçalho sem cortar páginas intermediárias", async () => {
	const { doc } = await ler(await documento.word(locacao("fiador")));
	expect(doc.getElementsByTagNameNS(NAMESPACE_WORD, "sectPr")).toHaveLength(1);
});

test("cabeçalho sem corte, data à direita e assinaturas indivisíveis", async () => {
	const { doc, zip } = await ler(await documento.word(locacao("fiador")));
	const paragrafos = Array.from(doc.getElementsByTagNameNS(NAMESPACE_WORD, "p"));
	const data = presente(
		paragrafos.find((paragrafo) =>
			paragrafo.textContent?.includes("João Pessoa, 20 de maio de 2026."),
		),
		"item",
	);
	expect(
		data.getElementsByTagNameNS(NAMESPACE_WORD, "jc")[0]?.getAttributeNS(NAMESPACE_WORD, "val"),
	).toBe("right");
	const titulo = presente(
		paragrafos.find((paragrafo) => paragrafo.textContent?.includes("CLÁUSULA SEGUNDA")),
		"item",
	);
	expect(
		titulo
			.getElementsByTagNameNS(NAMESPACE_WORD, "spacing")[0]
			?.getAttributeNS(NAMESPACE_WORD, "after"),
	).toBe("240");
	const testemunhas = presente(
		paragrafos.find((paragrafo) => paragrafo.textContent === "Testemunhas:"),
		"item",
	);
	expect(
		testemunhas
			.getElementsByTagNameNS(NAMESPACE_WORD, "sz")[0]
			?.getAttributeNS(NAMESPACE_WORD, "val"),
	).toBe("26");
	expect(
		testemunhas
			.getElementsByTagNameNS(NAMESPACE_WORD, "b")[0]
			?.getAttributeNS(NAMESPACE_WORD, "val"),
	).toBe("1");
	expect(
		Number(
			testemunhas
				.getElementsByTagNameNS(NAMESPACE_WORD, "spacing")[0]
				?.getAttributeNS(NAMESPACE_WORD, "after"),
		),
	).toBeGreaterThanOrEqual(240);
	for (const table of Array.from(doc.getElementsByTagNameNS(NAMESPACE_WORD, "tbl"))) {
		const rows = Array.from(table.getElementsByTagNameNS(NAMESPACE_WORD, "tr"));
		for (const paragrafo of Array.from(
			presente(rows[0], "item").getElementsByTagNameNS(NAMESPACE_WORD, "p"),
		))
			expect(paragrafo.getElementsByTagNameNS(NAMESPACE_WORD, "keepNext")).toHaveLength(1);
	}
	const header = new DOMParser().parseFromString(
		await lerParte(zip, "word/header1.xml"),
		"text/xml",
	);
	expect(
		header
			.getElementsByTagNameNS(NAMESPACE_WORD, "spacing")[0]
			?.getAttributeNS(NAMESPACE_WORD, "line"),
	).toBe("240");
});
