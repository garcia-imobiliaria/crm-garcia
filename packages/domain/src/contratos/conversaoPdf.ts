// Conversão de Word e planilhas em PDF pelo LibreOffice (`soffice --headless`), local: nenhum
// documento sai do servidor. Até duas conversões ao mesmo tempo, cada uma com perfil próprio;
// pedidos iguais em andamento esperam a mesma conversão; os PDFs ficam num cache privado em disco
// (`PDF_CACHE_DIR`), que sobrevive a reinícios, e num cache em memória dos últimos resultados.
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import JSZip from "jszip";

import { ErroContrato } from "./validacaoContrato";

const executar = promisify(execFile);

/** Converte o arquivo `entrada` (.docx ou .xlsx) em PDF dentro de `pasta`, como `soffice` faz. */
export type Conversor = (entrada: string, pasta: string) => Promise<void>;

/**
 * Conversor padrão: `soffice` (ou `LIBREOFFICE_BIN`) com perfil próprio na pasta temporária.
 *
 * @param entrada - Caminho do arquivo.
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
const emCurso = new Map<string, Promise<Buffer>>();
const cache = new Map<string, Promise<Buffer>>();
const LIMITE_CACHE = 20;
const CONVERSOES_SIMULTANEAS = 2;
let ativas = 0;
const espera: (() => void)[] = [];
let ultimaLimpeza = 0;
const VALIDADE_MS = 7 * 24 * 60 * 60 * 1000;
const LIMPEZA_MS = 60 * 60 * 1000;
const MAX_DISCO = 256 * 1024 * 1024;

/**
 * Pasta do cache em disco: `PDF_CACHE_DIR`, ou `data/contratos-pdf` fora dos testes.
 *
 * @returns A pasta, ou `null` sem cache em disco.
 */
function pastaCache(): string | null {
	if (process.env.PDF_CACHE_DIR) return process.env.PDF_CACHE_DIR;
	return process.env.NODE_ENV === "test" ? null : path.resolve("data/contratos-pdf");
}

/**
 * Chave do conteúdo. As datas internas do ZIP não são conteúdo: um contrato que não mudou
 * reaproveita o PDF.
 *
 * @param arquivo - Conteúdo do .docx ou .xlsx.
 *
 * @returns O hash hexadecimal.
 */
async function chaveConteudo(arquivo: Buffer): Promise<string> {
	const hash = createHash("sha256").update("pdf-v2:");
	if (arquivo.subarray(0, 2).toString() !== "PK") return hash.update(arquivo).digest("hex");
	const zip = await JSZip.loadAsync(arquivo);
	for (const [nome, parte] of Object.entries(zip.files).sort(([primeiro], [segundo]) =>
		primeiro.localeCompare(segundo),
	)) {
		if (parte.dir) continue;
		const conteudo = await parte.async("nodebuffer");
		hash.update(JSON.stringify([nome, conteudo.length])).update(conteudo);
	}
	return hash.digest("hex");
}

/**
 * Diz se os bytes começam como um PDF.
 *
 * @param bytes - Conteúdo.
 *
 * @returns `true` para um PDF.
 */
function ehPdf(bytes: Buffer): boolean {
	return bytes.subarray(0, 5).toString() === "%PDF-";
}

/**
 * PDF guardado em disco, se ainda válido.
 *
 * @param pasta - Pasta do cache, ou `null`.
 * @param chave - Chave do conteúdo.
 *
 * @returns O PDF, ou `null`.
 */
async function lerCache(pasta: string | null, chave: string): Promise<Buffer | null> {
	if (!pasta) return null;
	const arquivo = path.join(pasta, `${chave}.pdf`);
	try {
		if (Date.now() - (await stat(arquivo)).mtimeMs > VALIDADE_MS) return null;
		const pdf = await readFile(arquivo);
		return ehPdf(pdf) ? pdf : null;
	} catch {
		// Ausente ou ilegível: converte de novo.
		return null;
	}
}

/**
 * Apaga, no máximo uma vez por hora, os PDFs vencidos e os mais antigos acima do limite de disco,
 * inclusive depois de reiniciar.
 *
 * @param pasta - Pasta do cache.
 */
async function limparCache(pasta: string) {
	if (Date.now() - ultimaLimpeza < LIMPEZA_MS) return;
	ultimaLimpeza = Date.now();
	const nomes = (await readdir(pasta)).filter((nome) => /^[a-f0-9]{64}\.pdf$/.test(nome));
	const arquivos = await Promise.all(
		nomes.map(async (nome) => {
			const arquivo = path.join(pasta, nome);
			const info = await stat(arquivo);
			return { arquivo, tamanho: info.size, modificado: info.mtimeMs };
		}),
	);
	let total = arquivos.reduce((soma, item) => soma + item.tamanho, 0);
	for (const item of arquivos.sort((primeiro, segundo) => primeiro.modificado - segundo.modificado))
		if (Date.now() - item.modificado > VALIDADE_MS || total > MAX_DISCO) {
			await rm(item.arquivo, { force: true });
			total -= item.tamanho;
		}
}

/**
 * Guarda o PDF em disco (escrita atômica, só o dono lê).
 *
 * @param pasta - Pasta do cache, ou `null`.
 * @param chave - Chave do conteúdo.
 * @param pdf - PDF convertido.
 */
async function guardarCache(pasta: string | null, chave: string, pdf: Buffer) {
	if (!pasta) return;
	const temporario = path.join(pasta, `${chave}.${String(process.pid)}.${randomUUID()}.tmp`);
	try {
		await mkdir(pasta, { recursive: true, mode: 0o700 });
		await writeFile(temporario, pdf, { mode: 0o600 });
		await rename(temporario, path.join(pasta, `${chave}.pdf`));
		await limparCache(pasta);
	} catch {
		// Um cache cheio ou somente leitura não impede entregar o PDF já gerado.
	} finally {
		await rm(temporario, { force: true });
	}
}

/**
 * Roda a tarefa quando há vaga entre as conversões simultâneas.
 *
 * @param tarefa - Conversão.
 *
 * @returns O resultado da tarefa.
 */
async function comVaga<T>(tarefa: () => Promise<T>): Promise<T> {
	if (ativas >= CONVERSOES_SIMULTANEAS) await new Promise<void>((liberar) => espera.push(liberar));
	else ativas++;
	try {
		return await tarefa();
	} finally {
		const proxima = espera.shift();
		if (proxima) proxima();
		else ativas--;
	}
}

/**
 * Troca o conversor (testes) e limpa os caches em memória.
 *
 * @param novo - Conversor a usar; sem argumento, volta ao LibreOffice.
 */
export function usarConversor(novo: Conversor = libreOffice) {
	conversor = novo;
	cache.clear();
	emCurso.clear();
}

/**
 * Converte um arquivo do Office em PDF, pelos caches quando possível.
 *
 * @param arquivo - Conteúdo do arquivo.
 * @param extensao - Tipo do arquivo.
 *
 * @returns O PDF.
 */
async function pdfDeOffice(arquivo: Buffer, extensao: "docx" | "xlsx"): Promise<Buffer> {
	const chave = createHash("sha256")
		.update(extensao + (await chaveConteudo(arquivo)))
		.digest("hex");
	const pasta = pastaCache();
	const id = `${pasta ?? "memoria"}:${chave}`;
	const pronto = cache.get(id) ?? emCurso.get(id);
	if (pronto) return pronto;
	const converter = conversor;
	const resultado = (async () => {
		const salvo = await lerCache(pasta, chave);
		if (salvo) return salvo;
		return comVaga(async () => {
			const temporaria = await mkdtemp(path.join(os.tmpdir(), "crm-contrato-"));
			try {
				const entrada = path.join(temporaria, `contrato.${extensao}`);
				await writeFile(entrada, arquivo);
				await converter(entrada, temporaria);
				const pdf = await readFile(path.join(temporaria, "contrato.pdf"));
				if (!ehPdf(pdf)) throw new Error("O conversor não produziu um PDF válido.");
				await guardarCache(pasta, chave, pdf);
				return pdf;
			} catch (erro) {
				throw new ErroContrato(
					"Não foi possível gerar o PDF. Confira se o LibreOffice está instalado no servidor e tente novamente.",
					503,
					{ cause: erro },
				);
			} finally {
				await rm(temporaria, { recursive: true, force: true });
			}
		});
	})();
	emCurso.set(id, resultado);
	try {
		const pdf = await resultado;
		cache.set(id, Promise.resolve(pdf));
		const [antiga] = cache.keys();
		if (cache.size > LIMITE_CACHE && antiga) cache.delete(antiga);
		return pdf;
	} finally {
		emCurso.delete(id);
	}
}

/**
 * Converte um documento Word em PDF. Documentos iguais reutilizam a conversão.
 *
 * @param docx - Conteúdo do .docx.
 *
 * @returns O PDF.
 */
export function pdfDeWord(docx: Buffer): Promise<Buffer> {
	return pdfDeOffice(docx, "docx");
}

/**
 * Converte a planilha editável da vistoria em PDF, com os mesmos caches.
 *
 * @param xlsx - Conteúdo do .xlsx.
 *
 * @returns O PDF.
 */
export function pdfDePlanilha(xlsx: Buffer): Promise<Buffer> {
	return pdfDeOffice(xlsx, "xlsx");
}
