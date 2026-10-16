import "server-only";

import type * as z from "zod";

/**
 * Consulta a vitrine pública e valida a resposta com o contrato.
 *
 * @param schema - Contrato da resposta: `showcaseListResponse` ou `showcaseDetailResponse`.
 * @param caminho - Vazio ou `?filtros` para a listagem, `/id` para o detalhe.
 *
 * @returns A resposta validada, ou null quando o imóvel não existe (404).
 */
export async function buscarVitrine<S extends z.ZodType>(
	schema: S,
	caminho = "",
): Promise<z.output<S> | null> {
	const base = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");
	const r = await fetch(`${base}/publico/imoveis${caminho}`, {
		cache: "no-store",
		signal: AbortSignal.timeout(15000),
	});
	const falha = "Não foi possível consultar os imóveis. Tente novamente.";
	if (r.status === 404) return null;
	if (!r.ok) throw new Error(r.status === 400 ? "Confira os filtros informados." : falha);
	const resposta = schema.safeParse(await r.json());
	if (!resposta.success) throw new Error(falha, { cause: resposta.error });
	return resposta.data;
}
export const contato = (texto = "Olá! Gostaria de conversar sobre um imóvel da Garcia.") =>
	`https://wa.me/5583998965113?text=${encodeURIComponent(texto)}`;
export const moeda = (v?: number | string | null) =>
	Number(v).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
		maximumFractionDigits: 0,
	});
