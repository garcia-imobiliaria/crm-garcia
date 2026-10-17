// Conversão de Word em PDF pelo LibreOffice (`soffice --headless`), local: nenhum documento sai
// do servidor. Uma conversão por vez (o LibreOffice não aceita duas instâncias no mesmo perfil) e
// um cache em memória dos últimos resultados.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { ErroContrato } from "./validacaoContrato";

const executar = promisify(execFile);

/** Converte o arquivo `entrada` (.docx) em PDF dentro de `pasta`, como `soffice` faz. */
export type Conversor = (entrada: string, pasta: string) => Promise<void>;

/**
 * Conversor padrão: `soffice` (ou `LIBREOFFICE_BIN`) com perfil próprio na pasta temporária.
 *
 * @param entrada - Caminho do .docx.
 * @param pasta - Pasta de saída; o PDF recebe o mesmo nome com `.pdf`.
 */
const libreOffice: Conversor = async (entrada, pasta) => {
	await executar(
		process.env.LIBREOFFICE_BIN || "soffice",
		[
			`-env:UserInstallation=${pathToFileURL(path.join(pasta, "perfil")).href}`,
			"--headless",
			"--norestore",
			"--convert-to",
			"pdf",
			"--outdir",
			pasta,
			entrada,
		],
		{ timeout: 120_000, maxBuffer: 1024 * 1024 },
	);
};

let conversor: Conversor = libreOffice;
let fila: Promise<unknown> = Promise.resolve();
const cache = new Map<string, Promise<Buffer>>();
const LIMITE_CACHE = 20;

/**
 * Termina quando a conversão termina, sem repassar a falha: a fila anda mesmo depois de um erro,
 * que já chega a quem pediu aquela conversão.
 *
 * @param conversao - Conversão em andamento.
 */
async function semFalha(conversao: Promise<unknown>): Promise<void> {
	try {
		await conversao;
	} catch {
		// A falha é tratada por quem aguarda `conversao`.
	}
}

/**
 * Troca o conversor (testes) e limpa o cache.
 *
 * @param novo - Conversor a usar; sem argumento, volta ao LibreOffice.
 */
export function usarConversor(novo: Conversor = libreOffice) {
	conversor = novo;
	cache.clear();
}

/**
 * Converte um documento Word em PDF. Documentos iguais reutilizam a conversão.
 *
 * @param docx - Conteúdo do .docx.
 *
 * @returns O PDF.
 */
export function pdfDeWord(docx: Buffer): Promise<Buffer> {
	const chave = createHash("sha256").update(docx).digest("hex");
	const pronto = cache.get(chave);
	if (pronto) return pronto;
	const tarefa = async () => {
		const pasta = await mkdtemp(path.join(os.tmpdir(), "crm-contrato-"));
		try {
			const entrada = path.join(pasta, "contrato.docx");
			await writeFile(entrada, docx);
			try {
				await conversor(entrada, pasta);
				return await readFile(path.join(pasta, "contrato.pdf"));
			} catch (erro) {
				throw new ErroContrato(
					"Não foi possível gerar o PDF. Confira se o LibreOffice está instalado no servidor e tente novamente.",
					503,
					undefined,
					{ cause: erro },
				);
			}
		} finally {
			await rm(pasta, { recursive: true, force: true });
		}
	};
	// Uma conversão por vez: espera a anterior terminar, com sucesso ou não.
	const anterior = fila;
	const resultado = (async () => {
		await anterior;
		return tarefa();
	})();
	fila = semFalha(resultado);
	cache.set(chave, resultado);
	// Conversão que falhou sai do cache para a próxima tentativa refazer.
	void (async () => {
		try {
			await resultado;
		} catch {
			cache.delete(chave);
		}
	})();
	if (cache.size > LIMITE_CACHE) {
		const [antiga] = cache.keys();
		if (antiga) cache.delete(antiga);
	}
	return resultado;
}
