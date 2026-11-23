import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import JSZip from "jszip";
import { expect, test, vi } from "vitest";

import { pdfDeWord, usarConversor } from "../../src/contratos/conversaoPdf";

test("PDF reutiliza conteúdo idêntico apesar da data ZIP e após limpar memória", async () => {
	const pastaCache = await mkdtemp(path.join(os.tmpdir(), "pdf-cache-test-"));
	process.env.PDF_CACHE_DIR = pastaCache;
	const converter = vi.fn(async (_input: string, pasta: string) => {
		await writeFile(path.join(pasta, "contrato.pdf"), "%PDF-1.7 cached");
	});
	const word = async (year: number) => {
		const zip = new JSZip();
		zip.file("word/document.xml", "<test>same content</test>", { date: new Date(year, 1, 1) });
		return zip.generateAsync({ type: "nodebuffer" });
	};
	try {
		usarConversor(converter);
		await pdfDeWord(await word(2020));
		await pdfDeWord(await word(2026));
		expect(converter).toHaveBeenCalledTimes(1);
		usarConversor(converter);
		await pdfDeWord(await word(2026));
		expect(converter).toHaveBeenCalledTimes(1);
	} finally {
		usarConversor();
		delete process.env.PDF_CACHE_DIR;
		await rm(pastaCache, { recursive: true, force: true });
	}
});

test("PDF deduplica pedidos simultâneos, invalida alteração e permite repetir falhas", async () => {
	const converter = vi.fn(async (_input: string, pasta: string) => {
		await writeFile(path.join(pasta, "contrato.pdf"), "%PDF-1.7 valid");
	});
	usarConversor(converter);
	try {
		await Promise.all(Array.from({ length: 6 }, () => pdfDeWord(Buffer.from("same"))));
		expect(converter).toHaveBeenCalledTimes(1);
		await pdfDeWord(Buffer.from("changed"));
		expect(converter).toHaveBeenCalledTimes(2);
		const falha = vi
			.fn()
			.mockRejectedValueOnce(new Error("temporário"))
			.mockImplementation(converter);
		usarConversor(falha);
		await expect(pdfDeWord(Buffer.from("retry"))).rejects.toThrow("Não foi possível gerar");
		expect((await pdfDeWord(Buffer.from("retry"))).subarray(0, 5).toString()).toBe("%PDF-");
		expect(falha).toHaveBeenCalledTimes(2);
	} finally {
		usarConversor();
	}
});

test("conversão de vistoria usa extensão Excel e compartilha cache concorrente", async () => {
	const { pdfDePlanilha } = await import("../../src/contratos/conversaoPdf");
	const converter = vi.fn(async (input: string, pasta: string) => {
		expect(input).toMatch(/\.xlsx$/);
		await writeFile(path.join(pasta, "contrato.pdf"), "%PDF-1.7 spreadsheet");
	});
	usarConversor(converter);
	try {
		await Promise.all([
			pdfDePlanilha(Buffer.from("xlsx-sample")),
			pdfDePlanilha(Buffer.from("xlsx-sample")),
		]);
		expect(converter).toHaveBeenCalledTimes(1);
	} finally {
		usarConversor();
	}
});
