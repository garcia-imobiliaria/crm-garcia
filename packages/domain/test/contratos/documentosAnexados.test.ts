import { writeFile } from "node:fs/promises";
import path from "node:path";

import JSZip from "jszip";
import { afterEach, expect, test } from "vitest";

import { validarConfiguracao } from "../../src/contratos/configuracaoContrato";
import { pdfDeWord, usarConversor } from "../../src/contratos/conversaoPdf";
import { documentoValido, nomeArquivo } from "../../src/contratos/documentosAnexados";
import { ErroContrato } from "../../src/contratos/validacaoContrato";

afterEach(() => usarConversor());

/**
 * Minimal Word file with the given extra entries.
 *
 * @param extras - Extra zip entries.
 * @param tipos - Content of `[Content_Types].xml`.
 *
 * @returns The .docx bytes.
 */
async function docx(
	extras: Record<string, string> = {},
	tipos = '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
) {
	const zip = new JSZip();
	zip.file("[Content_Types].xml", tipos);
	zip.file("word/document.xml", "<w:document/>");
	for (const [nome, conteudo] of Object.entries(extras)) zip.file(nome, conteudo);
	return zip.generateAsync({ type: "nodebuffer" });
}

test("nome do download: título seguro, acentos preservados e sem extensão duplicada", () => {
	expect(nomeArquivo("Locação – Aluguel 1", "pdf")).toBe("Locação – Aluguel 1.pdf");
	expect(nomeArquivo("Contrato.docx", "docx")).toBe("Contrato.docx");
	expect(nomeArquivo("../A\r\nB: contrato", "pdf")).toBe(".. A B contrato.pdf");
	expect(nomeArquivo("", "pdf")).toBe("Contrato.pdf");
});

test("anexos: PDF pelo cabeçalho; Word sem macros, objetos incorporados ou caminhos suspeitos", async () => {
	const pdf = Buffer.from("%PDF-1.4\n%%EOF");
	expect(await documentoValido(pdf, "application/pdf")).toBe(true);
	expect(await documentoValido(Buffer.from("falso"), "application/pdf")).toBe(false);
	const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
	expect(await documentoValido(await docx(), mime)).toBe(true);
	expect(await documentoValido(Buffer.from("falso"), mime)).toBe(false);
	expect(await documentoValido(await docx({ "word/vbaProject.bin": "x" }), mime)).toBe(false);
	expect(await documentoValido(await docx({ "word/embeddings/a.bin": "x" }), mime)).toBe(false);
	expect(await documentoValido(await docx({}, "<Types macroEnabled/>"), mime)).toBe(false);
	expect(await documentoValido(pdf, "text/html")).toBe(false);
});

test("configuração padrão: índice, prazo, percentuais e as três cláusulas", () => {
	const ok = {
		indice_reajuste: "IPCA",
		prazo_meses: 30,
		multa_atraso: "2",
		juros_mensal: "",
		multa_rescisao: "3",
		clausula_fiador: " Fiança ",
		clausula_seguro: "Seguro",
		clausula_caucao: "Caução de {garantia_valor}",
	};
	expect(validarConfiguracao(ok)).toMatchObject({ prazo_meses: 30, clausula_fiador: "Fiança" });
	for (const ruim of [
		{ ...ok, indice_reajuste: "IGP" },
		{ ...ok, indice_reajuste: "Sem reajuste" },
		{ ...ok, prazo_meses: 0 },
		{ ...ok, multa_atraso: "dois" },
		{ ...ok, clausula_seguro: " " },
	])
		expect(() => validarConfiguracao(ruim)).toThrow(ErroContrato);
});

test("conversão em PDF: no máximo duas ao mesmo tempo, reaproveitada para o mesmo Word e 503 quando falha", async () => {
	let ativas = 0,
		maximo = 0,
		chamadas = 0;
	usarConversor(async (entrada, pasta) => {
		chamadas++;
		ativas++;
		maximo = Math.max(maximo, ativas);
		await new Promise((resolver) => setTimeout(resolver, 10));
		await writeFile(path.join(pasta, "contrato.pdf"), `%PDF-1.7 ${path.basename(entrada)}`);
		ativas--;
	});
	const [primeiro, segundo, terceiro] = await Promise.all([
		pdfDeWord(Buffer.from("a")),
		pdfDeWord(Buffer.from("b")),
		pdfDeWord(Buffer.from("a")),
		pdfDeWord(Buffer.from("c")),
		pdfDeWord(Buffer.from("d")),
	]);
	expect(maximo).toBe(2);
	expect(chamadas).toBe(4);
	expect(primeiro.toString()).toBe("%PDF-1.7 contrato.docx");
	expect(terceiro).toBe(primeiro);
	expect(segundo.length).toBeGreaterThan(0);
	usarConversor(() => Promise.reject(new Error("soffice ausente")));
	await expect(pdfDeWord(Buffer.from("x"))).rejects.toMatchObject({ status: 503 });
	// Saída que não é PDF também é falha.
	usarConversor(async (_entrada, pasta) => writeFile(path.join(pasta, "contrato.pdf"), "erro"));
	await expect(pdfDeWord(Buffer.from("y"))).rejects.toMatchObject({ status: 503 });
	// A falha não fica no cache nem trava a fila.
	usarConversor(async (_entrada, pasta) => writeFile(path.join(pasta, "contrato.pdf"), "%PDF-1.7"));
	expect((await pdfDeWord(Buffer.from("x"))).toString()).toBe("%PDF-1.7");
});
