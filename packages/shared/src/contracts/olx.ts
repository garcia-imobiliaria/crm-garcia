import * as z from "zod";

import { failureEnvelope, successEnvelope } from "./envelope";

/** Feature mapping row sent to the portal: the internal code and the portal's label (null when unmapped). */
export const olxFeatureMapping = z.object({
	codigo: z.string(),
	nome: z.string(),
	categoria: z.string(),
	destino: z.string().nullable(),
});

/** One listing as checked for the portal feed. `erros` keep it out; `avisos` do not. */
export const olxListing = z.object({
	id: z.uuid(),
	codigo: z.string(),
	titulo: z.string().nullable(),
	transacao: z.enum(["Sale/Rent", "For Sale", "For Rent"]),
	mapeamento: z.array(olxFeatureMapping),
	erros: z.array(z.string()),
	avisos: z.array(z.string()),
});

/** Result of checking the portal feed (`dados`). `xml` is present only when requested. */
export const olxFeedData = z.object({
	imoveis: z.array(olxListing),
	ignorados: z.number().int().nonnegative(),
	erros: z.array(z.string()),
	exportavel: z.boolean(),

	/** Whether the portal can read the feed (a token is configured). */
	ligado: z.boolean(),

	/** Last time the portal read the feed; `anuncios` is zero when none was ready. */
	ultima_leitura: z
		.object({
			lido_em: z.iso.datetime({ offset: true }),
			anuncios: z.number().int().nonnegative(),
		})
		.nullable(),
	xml: z.string().optional(),
});

/** `GET /api/integracoes/grupo-olx`. */
export const olxFeedResponse = successEnvelope(olxFeedData);

/** Type of one listing checked for the portal feed. */
export type OlxListing = z.infer<typeof olxListing>;

/** Type of the portal feed check result (`dados`). */
export type OlxFeedData = z.infer<typeof olxFeedData>;

/** Blocked export (422): the response still carries the feed data so the page can list the problems. */
export const olxBlockedResponse = z.object({
	sucesso: z.literal(false),
	mensagem: z.string(),
	dados: olxFeedData,
});

/** Every answer the feed endpoint gives: the check, the blocked export (with data), or a plain failure. */
export const olxFeedAnswer = z.union([olxFeedResponse, olxBlockedResponse, failureEnvelope]);
