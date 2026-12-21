import { mkdirSync } from "node:fs";
import path from "node:path";

import { nomeDoPng, nomeDoVideo, PASTA_BRUTO, PASTA_SAIDA } from "../../tools/ci/src/midia";
import { test as base } from "../fixtures";

import type { Page } from "@playwright/test";

export { entrar, entrarPelaInterface, expect } from "../fixtures";

/** Tempo que o último quadro fica na tela antes de a gravação acabar. */
const PAUSA_FINAL_MS = 1000;

/**
 * Nome do roteiro de um arquivo `<nome>.roteiro.ts`.
 *
 * @param arquivo - Caminho do arquivo do roteiro.
 *
 * @returns O nome, sem pasta nem sufixo.
 */
function nomeDoRoteiro(arquivo: string): string {
	return path.basename(arquivo).replace(/\.roteiro\.ts$/, "");
}

/**
 * Largura da tela do navegador, que dá nome aos arquivos.
 *
 * @param page - Página do roteiro.
 *
 * @returns A largura em pixels.
 */
function larguraDaTela(page: Page): number {
	const tela = page.viewportSize();
	if (tela === null) throw new Error("A página do roteiro não tem tamanho de tela.");
	return tela.width;
}

/**
 * `test` dos roteiros: o mesmo ambiente semeado das specs, mais a gravação. Ao fim do roteiro,
 * guarda o vídeo em `e2e/midia-bruto/<roteiro>-<largura>.webm`, de onde `bun run midia` o converte.
 */
export const test = base.extend<{ gravacao: undefined }>({
	gravacao: [
		async ({ page }, use, info) => {
			await use(undefined);
			const largura = larguraDaTela(page);
			await page.waitForTimeout(PAUSA_FINAL_MS);
			const video = page.video();
			await page.close();
			const destino = path.resolve(
				import.meta.dirname,
				"..",
				PASTA_BRUTO,
				nomeDoVideo(nomeDoRoteiro(info.file), largura),
			);
			mkdirSync(path.dirname(destino), { recursive: true });
			await video?.saveAs(destino);
		},
		{ auto: true },
	],
});

/**
 * Salva uma captura de tela do passo atual, no tamanho da tela do projeto (1280 ou 390 de largura).
 *
 * @param page - Página do roteiro.
 * @param passo - Nome do passo, como "menu com a versão"; vira parte do nome do arquivo.
 */
export async function capturar(page: Page, passo: string): Promise<void> {
	const arquivo = path.resolve(
		import.meta.dirname,
		"..",
		PASTA_SAIDA,
		nomeDoPng(nomeDoRoteiro(test.info().file), passo, larguraDaTela(page)),
	);
	mkdirSync(path.dirname(arquivo), { recursive: true });
	await page.screenshot({ path: arquivo });
}
