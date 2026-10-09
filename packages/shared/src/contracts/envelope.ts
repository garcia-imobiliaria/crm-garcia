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
});

/** Any envelope the API may return; used when a caller handles both outcomes. */
export const anyEnvelope = z.union([
	z.object({ sucesso: z.literal(true), dados: z.unknown().optional() }).loose(),
	failureEnvelope,
]);

/** Failure envelope type returned by every API error. */
export type FailureEnvelope = z.infer<typeof failureEnvelope>;
