import * as z from "zod";

/** Key in `sessionStorage` of the property catalog's position; the archive has its own. */
export const POSICAO_CATALOGO = "crm-catalogo-posicao";

/** Items per page of the catalog list (the API's default `limit`). */
export const POR_PAGINA = 20;

/** Largest `limit` the API accepts. */
const LIMITE_DA_API = 100;

const posicaoGuardada = z.object({
	chave: z.string(),
	paginas: z.number().int().positive(),
	topo: z.number().nonnegative(),
});

/** Where the catalog list was when the user left it: its query, pages loaded and scroll. */
export type PosicaoCatalogo = z.output<typeof posicaoGuardada>;

/**
 * Serializes a position to keep in `sessionStorage`.
 *
 * @param posicao - Query key, pages loaded and scroll of the list.
 *
 * @returns The text to store.
 */
export function textoDaPosicaoCatalogo(posicao: PosicaoCatalogo): string {
	return JSON.stringify(posicao);
}

/**
 * Reads a stored position, if it belongs to the query being shown.
 *
 * @param texto - Stored text, or `null` when there is none.
 * @param chave - Query key of the list now.
 *
 * @returns The pages loaded and the scroll, or `null` when absent, invalid or for another query.
 */
export function lerPosicaoCatalogo(
	texto: string | null,
	chave: string,
): Omit<PosicaoCatalogo, "chave"> | null {
	if (!texto) return null;
	let valor: unknown;
	try {
		valor = JSON.parse(texto);
	} catch {
		return null;
	}
	const posicao = posicaoGuardada.safeParse(valor);
	if (!posicao.success || posicao.data.chave !== chave) return null;
	return { paginas: posicao.data.paginas, topo: posicao.data.topo };
}

/**
 * The single request that brings back, fresh, the pages seen before leaving.
 *
 * @param paginas - Pages that were loaded.
 *
 * @returns The `limit` to ask for and how many pages of the list it covers.
 */
export function paginaDoRetorno(paginas: number): { limit: number; paginas: number } {
	const cabem = Math.min(paginas, LIMITE_DA_API / POR_PAGINA);
	return { limit: cabem * POR_PAGINA, paginas: cabem };
}
