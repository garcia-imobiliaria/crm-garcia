// Armazenamento dos arquivos enviados (D9). A linha do objeto é confirmada antes de o arquivo ser
// gravado e a referência vem depois: uma queda em qualquer ponto deixa um objeto sem referências,
// que a limpeza encontra. Um objeto é apagado quando nada o referencia; o arquivo, só se a chave
// for do prefixo deste ambiente.
import { createHash, randomUUID } from "node:crypto";

import { ErroDominio } from "../comum/erros";
import pool from "../comum/pool";
import transacao from "../comum/transacao";

import { driverDoAmbiente } from "./drivers";
import * as repositorio from "./repositorio";

import type { Driver } from "./drivers";

/** Limite padrão do total guardado: 8 GB (o R2 cobra acima de 10 GB). */
const LIMITE_PADRAO = 8 * 1024 ** 3;

/** Idade a partir da qual um objeto sem referências é lixo. */
const IDADE_LIXO_MINUTOS = 60;

/**
 * Prefixo das chaves deste ambiente (`ARMAZENAMENTO_PREFIXO`): `local`, `staging` ou
 * `preview/<branch>`.
 *
 * @returns O prefixo, sem barra no fim.
 */
export function prefixo(): string {
	return (process.env.ARMAZENAMENTO_PREFIXO || "local").replace(/\/+$/, "");
}

/**
 * Total que o armazenamento aceita (`ARMAZENAMENTO_LIMITE`, em bytes).
 *
 * @returns O limite em bytes.
 */
function limite(): number {
	const configurado = Number(process.env.ARMAZENAMENTO_LIMITE);
	return Number.isFinite(configurado) && configurado > 0 ? configurado : LIMITE_PADRAO;
}

/**
 * Guarda um arquivo e devolve o id do objeto, ainda sem referências: quem chama grava a
 * referência em seguida e chama `soltar` se não conseguir.
 *
 * @param bytes - Conteúdo, já conferido e preparado.
 * @param tipo - Tipo MIME.
 *
 * @returns O id do objeto.
 */
export async function guardar(bytes: Uint8Array, tipo: string): Promise<string> {
	const id = randomUUID();
	const chave = `${prefixo()}/${id}`;
	const hash = createHash("sha256").update(bytes).digest("hex");
	const cabe = await transacao((cliente) =>
		repositorio.inserirSeCouber(cliente, {
			id,
			chave,
			tipo,
			tamanho: bytes.length,
			hash,
			limite: limite(),
		}),
	);
	if (!cabe)
		throw new ErroDominio(
			"O espaço de armazenamento está cheio. Remova fotos que não são usadas ou fale com a gestão.",
			507,
		);
	try {
		await driverDoAmbiente().gravar(chave, bytes, tipo);
	} catch (erro) {
		await repositorio.apagar(pool, id);
		throw erro;
	}
	return id;
}

/**
 * Abre um objeto para leitura.
 *
 * @param id - Id do objeto.
 *
 * @returns Tipo, tamanho e o fluxo dos bytes, ou `undefined` se o objeto ou o arquivo não existe.
 */
export async function abrir(id: string) {
	const objeto = await repositorio.buscar(pool, id);
	if (!objeto) return undefined;
	const corpo = await driverDoAmbiente().ler(objeto.chave);
	if (!corpo) return undefined;
	return { tipo: objeto.tipo, tamanho: objeto.tamanho, corpo };
}

/**
 * Conteúdo inteiro de um objeto, para quem precisa dos bytes (conversão de Word em PDF,
 * documentos de até 10 MB).
 *
 * @param id - Id do objeto.
 *
 * @returns Os bytes, ou `undefined` se o objeto ou o arquivo não existe.
 */
export async function lerBytes(id: string): Promise<Buffer | undefined> {
	const objeto = await abrir(id);
	return objeto && Buffer.from(await new Response(objeto.corpo).arrayBuffer());
}

/**
 * Apaga, entre os objetos dados, os que nada referencia. A linha fica travada até o arquivo sair,
 * então uma referência gravada ao mesmo tempo espera e mantém o objeto; se o arquivo não sai, a
 * transação desfaz a exclusão da linha. Uma falha não é
 * propagada: o objeto fica para a próxima limpeza.
 *
 * @param ids - Objetos que perderam uma referência.
 */
export async function soltar(ids: Iterable<string>): Promise<void> {
	const proprio = `${prefixo()}/`;
	for (const id of new Set(ids))
		try {
			await transacao(async (cliente) => {
				const objeto = await repositorio.travarSeSolto(cliente, id);
				if (!objeto) return;
				// A linha sai antes do arquivo: se algo ainda a referencia, a chave estrangeira recusa
				// e o arquivo fica.
				await repositorio.apagar(cliente, id);
				if (objeto.chave.startsWith(proprio)) await driverDoAmbiente().apagar(objeto.chave);
			});
		} catch (erro) {
			console.error("Objeto sem referências mantido para a limpeza:", erro);
		}
}

/**
 * Apaga os objetos deste ambiente sem referências há mais de uma hora: sobras de quedas, de
 * transações desfeitas e de exclusões em cascata. Objetos de outros prefixos ficam.
 */
export async function limpar(): Promise<void> {
	await soltar(await repositorio.soltosAntigos(pool, `${prefixo()}/`, IDADE_LIXO_MINUTOS));
}

/**
 * Soltar seguido da limpeza: o que roda depois de qualquer exclusão, até a F-03 agendar a
 * limpeza.
 *
 * @param ids - Objetos que perderam uma referência.
 */
export async function soltarELimpar(ids: Iterable<string>): Promise<void> {
	await soltar(ids);
	await limpar();
}

/** Como uma resposta com o objeto pode ser guardada em cache. */
export type CacheObjeto = "privado" | "sem-cache";

/**
 * Cabeçalhos da resposta que entrega um objeto. Fotos do painel ficam um dia no cache do
 * navegador (o conteúdo de um objeto nunca muda); documentos e a vitrine não ficam.
 *
 * @param objeto - Tipo e tamanho do objeto.
 * @param objeto.tipo - Tipo MIME.
 * @param objeto.tamanho - Tamanho em bytes.
 * @param cache - Política de cache.
 *
 * @returns Os cabeçalhos.
 */
export function cabecalhos(
	objeto: { tipo: string; tamanho: number },
	cache: CacheObjeto,
): Record<string, string> {
	return {
		"Content-Type": objeto.tipo,
		"Content-Length": String(objeto.tamanho),
		"Cache-Control": cache === "privado" ? "private, max-age=86400" : "no-store",
		"X-Content-Type-Options": "nosniff",
		"Content-Security-Policy": "default-src 'none'",
	};
}

/** Tamanho do objeto da verificação: grande o bastante para passar por mais de uma parte. */
const BYTES_VERIFICACAO = 1024 * 1024;

/**
 * Verifica o armazenamento de ponta a ponta: grava um objeto de teste sob
 * `<prefixo>/verificacao/`, lê de volta em fluxo conferindo o hash e o apaga. Não passa pela
 * tabela de objetos.
 *
 * @param driver - Onde verificar; o do ambiente por padrão.
 *
 * @returns O tamanho do objeto e quanto levou.
 *
 * @throws {Error} Quando os bytes lidos diferem dos gravados ou o objeto continua depois de
 *   apagado; uma falha do driver propaga o erro dele.
 */
export async function verificar(driver: Driver = driverDoAmbiente()) {
	const inicio = performance.now();
	const chave = `${prefixo()}/verificacao/${randomUUID()}`;
	const bytes = new Uint8Array(BYTES_VERIFICACAO).map((_, posicao) => (posicao * 7) % 256);
	const esperado = createHash("sha256").update(bytes).digest("hex");
	await driver.gravar(chave, bytes, "application/octet-stream");
	try {
		const corpo = await driver.ler(chave);
		const lido = corpo && new Uint8Array(await new Response(corpo).arrayBuffer());
		if (!lido || createHash("sha256").update(lido).digest("hex") !== esperado)
			throw new Error(`O armazenamento devolveu outros bytes em ${chave}.`);
		await driver.apagar(chave);
		if ((await driver.ler(chave)) !== undefined)
			throw new Error(`O armazenamento não apagou ${chave}.`);
		return { bytes: BYTES_VERIFICACAO, ms: Math.round(performance.now() - inicio) };
	} finally {
		await driver.apagar(chave);
	}
}
