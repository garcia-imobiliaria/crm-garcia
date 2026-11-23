import * as z from "zod";

import { failureEnvelope, propertySnapshotJson } from "@crm/shared";

/**
 * One page of `/api/imoveis` or `/api/arquivo` as the catalog and the map read it. Items keep
 * every field the API sends: archive items add the event date, origin and snapshot.
 */
export const paginaCatalogo = z.object({
	sucesso: z.literal(true),
	dados: z.array(
		propertySnapshotJson
			.extend({
				id: z.string(),
				data_evento: z.string().nullish(),
				origem: z.string().nullish(),
			})
			.loose(),
	),
	page: z.number().int(),
	total: z.number().int().nonnegative(),
	total_paginas: z.number().int().nonnegative(),
	limit: z.number().int().optional(),
	localizacao: z.object({ com: z.number().int(), sem: z.number().int() }).optional(),
});

/** One validated page of the property or archive catalog. */
export type PaginaCatalogo = z.output<typeof paginaCatalogo>;

/**
 * Reads a catalog response: the API's validation errors or message on failure, the validated
 * page on success.
 *
 * @param resposta - Response of `/api/imoveis` or `/api/arquivo`.
 * @param padrao - Message when the body is neither a failure envelope nor a valid page.
 *
 * @returns The validated page.
 */
export async function lerPaginaCatalogo(
	resposta: Response,
	padrao: string,
): Promise<PaginaCatalogo> {
	const corpo: unknown = await resposta.json();
	const falha = failureEnvelope.safeParse(corpo);
	if (falha.success) throw new Error(falha.data.erros?.join(" ") || falha.data.mensagem || padrao);
	const pagina = paginaCatalogo.safeParse(corpo);
	if (!resposta.ok || !pagina.success)
		throw new Error(padrao, pagina.success ? undefined : { cause: pagina.error });
	return pagina.data;
}
