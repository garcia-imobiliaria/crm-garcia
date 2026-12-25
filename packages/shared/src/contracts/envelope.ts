import * as z from "zod";

/**
 * Success envelope: `{ sucesso: true, dados }`.
 *
 * @param data - Schema of the `dados` payload.
 *
 * @returns A schema for the full envelope.
 */
export function successEnvelope<T extends z.ZodType>(data: T) {
	return z.object({ sucesso: z.literal(true), dados: data });
}

/**
 * Paginated envelope: `{ sucesso, dados, total, page, total_paginas }`.
 *
 * @param item - Schema of one element of `dados`.
 *
 * @returns A schema for the paginated envelope.
 */
export function paginatedEnvelope<T extends z.ZodType>(item: T) {
	return z.object({
		sucesso: z.literal(true),
		dados: z.array(item),
		total: z.number().int().nonnegative(),
		page: z.number().int().positive(),
		total_paginas: z.number().int().nonnegative(),
	});
}

/** Failure envelope returned by every API error: `{ sucesso: false, mensagem, erros? }`. */
export const failureEnvelope = z.object({
	sucesso: z.literal(false),
	mensagem: z.string(),
	erros: z.array(z.string()).optional(),

	/** Message per form field, when the request names fields (`dados.locadores.0.nome`, ...). */
	campos: z.record(z.string(), z.string()).optional(),

	/** The contact that already has the identifier, only when the user may see it. */
	contato_existente: z.object({ id: z.uuid(), nome: z.string() }).optional(),

	/** The agreement that already occupies the property, only when the user may see it. */
	contrato_existente: z.object({ id: z.uuid(), titulo: z.string() }).optional(),
});

/** Failure envelope type returned by every API error. */
export type FailureEnvelope = z.infer<typeof failureEnvelope>;
