import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import JSZip from "jszip";
import { expect, test, vi } from "vitest";

import { documentoBaseCadastro } from "../../src/cadastro/documentos";
import { usarConversor } from "../../src/contratos/conversaoPdf";
import { lerParte } from "../apoio/office";

const pasta = path.resolve(import.meta.dirname, "../../modelos/cadastro");
const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

for (const [tipo, modalidade, arquivo] of [
	["autorizacao_venda", "venda", "autorizacao-venda.docx"],
	["ficha_locacao", "locacao", "ficha-locacao.docx"],
] as const) {
	test(`${tipo}: entrega o modelo aprovado byte a byte`, async () => {
		const documento = await documentoBaseCadastro(tipo, modalidade, "docx");
		expect(documento.mime).toBe(mime);
		expect(documento.conteudo.equals(await readFile(path.join(pasta, arquivo)))).toBe(true);
	});
}

test("a ficha serve a locatário e fiador: nenhum papel vem marcado e a declaração começa em outra página", async () => {
	const documento = await documentoBaseCadastro("ficha_locacao", "locacao", "docx");
	const xml = await lerParte(await JSZip.loadAsync(documento.conteudo), "word/document.xml");
	expect(xml).toContain("(  ) LOCATÁRIO(A)");
	expect(xml).toContain("(  ) FIADOR(A)");
	expect(xml.split("Declaro serem verdadeiros")[0]?.split("<w:p ").at(-1)).toContain(
		"w:pageBreakBefore",
	);
});

test("autorização de venda mantém os campos de identificação em fluxo contínuo", async () => {
	const documento = await documentoBaseCadastro("autorizacao_venda", "venda", "docx");
	const xml = await lerParte(await JSZip.loadAsync(documento.conteudo), "word/document.xml");
	const paragrafo = xml
		.match(/<w:p[\s>][\s\S]*?<\/w:p>/g)
		?.find((trecho) => trecho.includes("Imovel:"));
	expect(paragrafo).toBeDefined();
	expect(paragrafo).not.toContain("<w:br");
	expect(paragrafo).toContain("Endereço:");
	expect(paragrafo).toContain("CEP:");
});

test("a ficha pede Xerox ou PDF e separa os documentos de locatário e fiador", async () => {
	const documento = await documentoBaseCadastro("ficha_locacao", "locacao", "docx");
	const xml = await lerParte(await JSZip.loadAsync(documento.conteudo), "word/document.xml");
	const texto = xml.replaceAll(/<[^>]+>/g, "");
	expect(texto).toContain("DOCUMENTOS OBRIGATÓRIOS PARA LOCAÇÃO, EM XEROX OU PDF");
	const locatario = texto
		.split("O pretenso LOCATÁRIO “PESSOA FÍSICA”")[1]
		?.split("O pretenso LOCATÁRIO “PESSOA JURÍDICA”")[0];
	expect(locatario).toBeDefined();
	expect(locatario).not.toContain("Comprovante de Residência");
	const fiadores = texto.split("Os pretensos FIADORES")[1]?.split("OBSERVAÇÕES:")[0];
	expect(fiadores).toContain("CPF e RG (CASAL) apresentar originais.");
	expect(fiadores).toMatch(/comprovante de Residência/i);
});

for (const [tipo, modalidade, formato] of [
	["autorizacao_locacao", "locacao", "docx"],
	["autorizacao_venda", "locacao", "docx"],
	["ficha_locacao", "venda", "docx"],
	["ficha_locacao", "temporada", "docx"],
	["ficha_locacao", "locacao", "exe"],
	["inexistente", "locacao", "docx"],
	["__proto__", "locacao", "docx"],
]) {
	test(`rejeita ${tipo} em ${modalidade} no formato ${formato}`, async () => {
		await expect(documentoBaseCadastro(tipo, modalidade, formato)).rejects.toMatchObject({
			status: 400,
		});
	});
}

test("PDF usa o conversor existente e entrega o PDF em chamadas concorrentes", async () => {
	const converter = vi.fn(async (_entrada: string, destino: string) => {
		await writeFile(path.join(destino, "contrato.pdf"), "%PDF-1.7 documento teste");
	});
	usarConversor(converter);
	try {
		const documentos = await Promise.all(
			Array.from({ length: 2 }, () => documentoBaseCadastro("autorizacao_venda", "venda", "pdf")),
		);
		for (const documento of documentos) {
			expect(documento.mime).toBe("application/pdf");
			expect(documento.nome).toBe("Autorização de venda.pdf");
			expect(documento.conteudo.subarray(0, 5).toString()).toBe("%PDF-");
		}
	} finally {
		usarConversor();
	}
});
