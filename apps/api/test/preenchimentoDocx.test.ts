import { DOMParser } from "@xmldom/xmldom";
import JSZip from "jszip";
import { expect, test } from "vitest";
import * as documento from "../src/services/documentoContrato";
import { prepararModeloBase } from "../src/services/modeloBaseContrato";
import { renderizar } from "../src/services/preenchimentoDocx";
import { locacao, venda } from "./support/contratos";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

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
	const doc = new DOMParser().parseFromString(xml, "text/xml");
	const paragrafos = Array.from(doc.getElementsByTagNameNS(W, "p")).map((p) =>
		Array.from(p.getElementsByTagNameNS(W, "t"))
			.map((t) => t.textContent ?? "")
			.join(""),
	);
	return { zip, doc, xml, paragrafos, texto: paragrafos.join("\n") };
}

/**
 * Runs whose text contains a value, with their bold and color.
 *
 * @param doc - Word body.
 * @param trecho - Text to look for.
 *
 * @returns Bold and color of each run with the text.
 */
function runsCom(doc: Document, trecho: string) {
	return Array.from(doc.getElementsByTagNameNS(W, "r"))
		.filter((r) =>
			Array.from(r.getElementsByTagNameNS(W, "t")).some((t) => t.textContent?.includes(trecho)),
		)
		.map((r) => ({
			negrito: r.getElementsByTagNameNS(W, "b")[0]?.getAttributeNS(W, "val") ?? null,
			cor: r.getElementsByTagNameNS(W, "color")[0]?.getAttributeNS(W, "val") ?? null,
		}));
}

test("locação preenchida: qualificação, valores em negrito, assinaturas e nada do exemplo", async () => {
	const d = { ...locacao("fiador"), clausulas: "Cláusula adicional de teste." };
	const { doc, texto, paragrafos } = await ler(await documento.word(d));
	expect(texto).toContain("I – LOCADORA: Pessoa A, brasileira, solteira, professora");
	expect(texto).toContain("Endereço do Imóvel: Rua Exemplo, 20");
	expect(texto).toContain("R$ 1.000,00 (mil reais)");
	expect(texto).toContain("Cláusula adicional de teste.");
	expect(texto).not.toMatch(/NOME COMPLETO|CPF xxx|sigla rg|valor por extenso/);
	// Assinaturas: locatária e fiadora com documento, testemunhas em branco.
	expect(paragrafos).toContain("Pessoa B (Locatária)");
	expect(paragrafos).toContain("CPF: 992.222.333-44");
	expect(paragrafos).toContain("Pessoa C (Fiadora)");
	expect(paragrafos.filter((p) => p === " (Testemunha)")).toHaveLength(2);
	expect(paragrafos).toContain("João Pessoa, 20 de maio de 2026.");
	// A cidade e a data vêm depois das cláusulas e antes das assinaturas.
	const local = paragrafos.indexOf("João Pessoa, 20 de maio de 2026.");
	expect(paragrafos.indexOf("Cláusula adicional de teste.")).toBeLessThan(local);
	expect(paragrafos.indexOf("Pessoa B (Locatária)")).toBeGreaterThan(local);
	expect(runsCom(doc, "R$ 1.000,00 (mil reais)").every((r) => r.negrito === "1")).toBe(true);
	expect(runsCom(doc, "CLÁUSULA PRIMEIRA").every((r) => r.negrito === "1")).toBe(true);
	// Tabelas: administradora, locatária, fiadora e testemunhas.
	expect(doc.getElementsByTagNameNS(W, "tbl")).toHaveLength(4);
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
	expect(doc.getElementsByTagNameNS(W, "tbl")).toHaveLength(2);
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
	const ps = Array.from(doc.getElementsByTagNameNS(W, "p"));
	const p = ps.find((p) => p.textContent?.includes("Representados por sua administradora:"));
	expect(p?.getElementsByTagNameNS(W, "spacing")[0]?.getAttributeNS(W, "after")).toBe("240");
});

test("administradora não herda desenho residual e cabeçalho tem margem", async () => {
	const { doc } = await ler(await documento.word(locacao("fiador")));
	const ps = Array.from(doc.getElementsByTagNameNS(W, "p"));
	const adm = ps.find((p) => p.textContent?.includes("II – ADMINISTRADORA"));
	expect(adm?.getElementsByTagNameNS(W, "drawing")).toHaveLength(0);
	for (const m of Array.from(doc.getElementsByTagNameNS(W, "pgMar")))
		expect(Number(m.getAttributeNS(W, "header"))).toBe(0);
});

test("locação usa uma seção para repetir cabeçalho sem cortar páginas intermediárias", async () => {
	const { doc } = await ler(await documento.word(locacao("fiador")));
	expect(doc.getElementsByTagNameNS(W, "sectPr")).toHaveLength(1);
});

test("cabeçalho sem corte, data à direita e assinaturas indivisíveis", async () => {
	const { doc, zip } = await ler(await documento.word(locacao("fiador")));
	const ps = Array.from(doc.getElementsByTagNameNS(W, "p"));
	const data = ps.find((p) => p.textContent?.includes("João Pessoa, 20 de maio de 2026."))!;
	expect(data.getElementsByTagNameNS(W, "jc")[0]?.getAttributeNS(W, "val")).toBe("right");
	const titulo = ps.find((p) => p.textContent?.includes("CLÁUSULA SEGUNDA"))!;
	expect(titulo.getElementsByTagNameNS(W, "spacing")[0]?.getAttributeNS(W, "after")).toBe("240");
	const testemunhas = ps.find((p) => p.textContent === "Testemunhas:")!;
	expect(testemunhas.getElementsByTagNameNS(W, "sz")[0]?.getAttributeNS(W, "val")).toBe("26");
	expect(testemunhas.getElementsByTagNameNS(W, "b")[0]?.getAttributeNS(W, "val")).toBe("1");
	expect(
		Number(testemunhas.getElementsByTagNameNS(W, "spacing")[0]?.getAttributeNS(W, "after")),
	).toBeGreaterThanOrEqual(240);
	for (const table of Array.from(doc.getElementsByTagNameNS(W, "tbl"))) {
		const rows = Array.from(table.getElementsByTagNameNS(W, "tr"));
		for (const p of Array.from(rows[0]!.getElementsByTagNameNS(W, "p")))
			expect(p.getElementsByTagNameNS(W, "keepNext")).toHaveLength(1);
	}
	const header = new DOMParser().parseFromString(
		await zip.file("word/header1.xml")!.async("string"),
		"text/xml",
	);
	expect(header.getElementsByTagNameNS(W, "spacing")[0]?.getAttributeNS(W, "line")).toBe("240");
});
