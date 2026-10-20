// Conversão local com cache privado persistente, deduplicação e perfis isolados.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
import JSZip from "jszip";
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
const emCurso = new Map<string, Promise<Buffer>>();
let ativos = 0;
const espera: (() => void)[] = [];
let ultimaLimpeza = 0;
const VALIDADE = 7 * 24 * 60 * 60 * 1000;
const MAX_DISCO = 256 * 1024 * 1024;

function pastaCache(): string | null {
	return (
		process.env.PDF_CACHE_DIR ||
		(process.env.NODE_ENV === "test" ? null : path.resolve("data/contratos-pdf"))
	);
}

/** ZIP timestamps are not document content: unchanged contracts must reuse their PDF. */
async function chaveConteudo(docx: Buffer): Promise<string> {
	const hash = createHash("sha256").update("pdf-v2:");
	if (docx.subarray(0, 2).toString() !== "PK") return hash.update(docx).digest("hex");
	const zip = await JSZip.loadAsync(docx);
	for (const nome of Object.keys(zip.files).sort()) {
		const arquivo = zip.files[nome]!;
		if (arquivo.dir) continue;
		const conteudo = await arquivo.async("nodebuffer");
		hash.update(JSON.stringify([nome, conteudo.length])).update(conteudo);
	}
	return hash.digest("hex");
}
function ePdf(b: Buffer): boolean {
	return b.subarray(0, 5).toString() === "%PDF-";
}
async function lerCache(pasta: string | null, chave: string): Promise<Buffer | null> {
	if (!pasta) return null;
	const arquivo = path.join(pasta, chave + ".pdf");
	try {
		if (Date.now() - (await stat(arquivo)).mtimeMs > VALIDADE) return null;
		const pdf = await readFile(arquivo);
		return ePdf(pdf) ? pdf : null;
	} catch {
		return null;
	}
}
async function guardarCache(pasta: string | null, chave: string, pdf: Buffer) {
	if (!pasta) return;
	let temporario: string | undefined;
	try {
		await mkdir(pasta, { recursive: true, mode: 0o700 });
		temporario = path.join(pasta, `${chave}.${process.pid}.${crypto.randomUUID()}.tmp`);
		await writeFile(temporario, pdf, { mode: 0o600 });
		await rename(temporario, path.join(pasta, chave + ".pdf"));
		// Private cache is disposable; expire documents and cap disk usage, including after restart.
		if (Date.now() - ultimaLimpeza < 3600_000) return;
		ultimaLimpeza = Date.now();
		const arquivos = await Promise.all(
			(await readdir(pasta))
				.filter((n) => /^[a-f0-9]{64}\.pdf$/.test(n))
				.map(async (nome) => {
					const arquivo = path.join(pasta, nome);
					const info = await stat(arquivo);
					return { arquivo, tamanho: info.size, data: info.mtimeMs };
				}),
		);
		let tamanho = arquivos.reduce((total, a) => total + a.tamanho, 0);
		for (const a of arquivos.sort((a, b) => a.data - b.data)) {
			if (Date.now() - a.data > VALIDADE || tamanho > MAX_DISCO) {
				await rm(a.arquivo, { force: true });
				tamanho -= a.tamanho;
			}
		}
	} catch {
		// A read-only/full cache volume must not prevent delivering a successfully generated PDF.
	} finally {
		if (temporario) await rm(temporario, { force: true }).catch(() => undefined);
	}
}
async function comVaga<T>(tarefa: () => Promise<T>): Promise<T> {
	if (ativos >= 2) await new Promise<void>((resolve) => espera.push(resolve));
	else ativos++;
	try {
		return await tarefa();
	} finally {
		const proxima = espera.shift();
		if (proxima) proxima();
		else ativos--;
	}
}
const cache = new Map<string, Promise<Buffer>>();
const LIMITE_CACHE = 20;

/**
 * Troca o conversor (testes) e limpa o cache.
 *
 * @param novo - Conversor a usar; sem argumento, volta ao LibreOffice.
 */
export function usarConversor(novo: Conversor = libreOffice) {
	conversor = novo;
	cache.clear();
	emCurso.clear();
}

/**
 * Converte um documento Word em PDF. Documentos iguais reutilizam a conversão.
 *
 * @param docx - Conteúdo do .docx.
 *
 * @returns O PDF.
 */
export async function pdfDeWord(docx: Buffer): Promise<Buffer> {
	return pdfDeOffice(docx, "docx");
}

/** Converts an editable inspection workbook using the same private bounded cache. */
export async function pdfDePlanilha(xlsx: Buffer): Promise<Buffer> {
	return pdfDeOffice(xlsx, "xlsx");
}

async function pdfDeOffice(docx: Buffer, extensao: "docx" | "xlsx"): Promise<Buffer> {
	const chave = createHash("sha256")
		.update(extensao + (await chaveConteudo(docx)))
		.digest("hex");
	const pasta = pastaCache();
	const id = `${pasta ?? "memory"}:${chave}`;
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
				await writeFile(entrada, docx);
				await converter(entrada, temporaria);
				const pdf = await readFile(path.join(temporaria, "contrato.pdf"));
				if (!ePdf(pdf)) throw new Error("Conversor não produziu um PDF válido.");
				await guardarCache(pasta, chave, pdf);
				return pdf;
			} catch (e) {
				throw new ErroContrato(
					"Não foi possível gerar o PDF. Confira se o LibreOffice está instalado no servidor e tente novamente.",
					503,
					undefined,
					{ cause: e },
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
		if (cache.size > LIMITE_CACHE) cache.delete(cache.keys().next().value!);
		return pdf;
	} finally {
		emCurso.delete(id);
	}
}
