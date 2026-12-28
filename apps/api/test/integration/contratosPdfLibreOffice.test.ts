// PDF de contrato convertido pelo LibreOffice de verdade (sem o `soffice-falso.sh` das pilhas).
// Precisa de `soffice` e `pdftotext` (poppler-utils) no PATH; sem eles o teste falha, não é pulado.
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { expect, test } from "vitest";

import { documentoBaseCadastro } from "@crm/domain/src/cadastro/documentos";
import { pdfDePlanilha } from "@crm/domain/src/contratos/conversaoPdf";
import * as documento from "@crm/domain/src/contratos/documentoContrato";
import { planilhaVistoria } from "@crm/domain/src/contratos/vistoria";

import { locacao, venda } from "../../../../packages/domain/test/apoio/contratos";

const executar = promisify(execFile);

/**
 * Texto de um PDF, como `pdftotext -layout` extrai.
 *
 * @param pdf - Conteúdo do PDF.
 *
 * @returns O texto de todas as páginas.
 */
async function textoDo(pdf: Buffer): Promise<string> {
	const pasta = await mkdtemp(path.join(os.tmpdir(), "crm-pdf-teste-"));
	try {
		const arquivo = path.join(pasta, "contrato.pdf");
		await writeFile(arquivo, pdf);
		const { stdout } = await executar("pdftotext", ["-layout", arquivo, "-"], {
			maxBuffer: 8 * 1024 * 1024,
		});
		return stdout;
	} finally {
		await rm(pasta, { recursive: true, force: true });
	}
}

for (const [tipo, modalidade, titulo, nome] of [
	["autorizacao_venda", "venda", "AUTORIZAÇÃO DE VENDA", "Autorização de venda.pdf"],
	["ficha_locacao", "locacao", "FIADOR", "Ficha de cadastro de locação.pdf"],
] as const) {
	test(`documento base ${tipo}: PDF real tem várias linhas de texto do modelo aprovado`, async () => {
		const pdf = await documentoBaseCadastro(tipo, modalidade, "pdf");
		expect(pdf.nome).toBe(nome);
		expect(pdf.mime).toBe("application/pdf");
		expect(pdf.conteudo.subarray(0, 5).toString()).toBe("%PDF-");
		const texto = await textoDo(pdf.conteudo);
		expect(texto).toContain(titulo);
		expect(texto).toContain("CPF");
	});
}

for (const garantia of ["fiador", "seguro", "caucao"] as const) {
	test(`locação com ${garantia}: PDF real traz os dados preenchidos e nenhuma variável`, async () => {
		const pdf = await documento.pdf(locacao(garantia));
		expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
		const texto = await textoDo(pdf);
		expect(texto).toMatch(/CONTRATO DE LOCAÇÃO RESIDENCIAL/);
		expect(texto).toContain("Pessoa A");
		expect(texto).toContain("Pessoa B");
		if (garantia === "fiador") expect(texto).toContain("Pessoa C");
		expect(texto).not.toMatch(/\{[a-z_]+\}/);
	});
}

test("compra e venda de herdeiros: PDF real traz as partes e nenhuma variável", async () => {
	const pdf = await documento.pdf(venda());
	expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
	const texto = await textoDo(pdf);
	expect(texto).toContain("Pessoa A");
	expect(texto).toContain("Pessoa B");
	expect(texto).not.toMatch(/\{[a-z_]+\}/);
});

test("vistoria: a planilha vira um PDF real com o endereço, as partes e o ambiente", async () => {
	const planilha = await planilhaVistoria(
		{
			modelo: "Casa mobiliada",
			ambientes: [{ nome: "Sala de estar", grupo: "Sala", itens: ["Pintura"] }],
		},
		{ endereco: "Rua das Acácias, 40", locadores: "Pessoa A", locatarios: "Pessoa B" },
	);
	const texto = await textoDo(await pdfDePlanilha(planilha));
	for (const trecho of ["Rua das Acácias, 40", "Pessoa A", "Pessoa B", "Sala de estar", "Pintura"])
		expect(texto).toContain(trecho);
});
