import "server-only";

import { API_URL, CABECALHOS_API } from "./api-server";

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
	const retorno = await fetch(`${API_URL}/publico/imoveis${caminho}`, {
		headers: CABECALHOS_API,
		cache: "no-store",
		signal: AbortSignal.timeout(15000),
	});
	const falha = "Não foi possível consultar os imóveis. Tente novamente.";
	if (retorno.status === 404) return null;
	if (!retorno.ok)
		throw new Error(retorno.status === 400 ? "Confira os filtros informados." : falha);
	const resposta = schema.safeParse(await retorno.json());
	if (!resposta.success) throw new Error(falha, { cause: resposta.error });
	return resposta.data;
}
export const contato = (texto = "Olá! Gostaria de conversar sobre um imóvel da Garcia.") =>
	`https://wa.me/5583998965113?text=${encodeURIComponent(texto)}`;
export const moeda = (valor?: number | string | null) =>
	Number(valor).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
		maximumFractionDigits: 0,
	});
