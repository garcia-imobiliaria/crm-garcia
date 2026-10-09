import * as z from "zod";
import { archiveOriginSchema } from "./enums";
import { propertyInput } from "./properties";

const numericText = z.string().nullable();

/** Archive event row: a snapshot of a property at the time of a deal. */
export const archiveEventRecord = z.object({
	id: z.uuid(),
	imovel_id: z.uuid().nullable(),
	dados: z.record(z.string(), z.unknown()),
	data_evento: z.string(),
	origem: archiveOriginSchema,
	criado_por: z.uuid().nullable(),
	comissao: numericText,
	reaberto_imovel_id: z.uuid().nullable(),
	reaberto_em: z.string().nullable(),
	criado_em: z.string(),
	atualizado_em: z.string(),
});

/** Archive event row as stored in `archive_events`, with its snapshot payload. */
export type ArchiveEventRecord = z.infer<typeof archiveEventRecord>;

/**
 * Body to register an archive event (`POST /api/arquivo`). `dados` is validated with the
 * property rules (`validarDadosImovel`, not partial), so it reuses `propertyInput`.
 */
export const archiveEventInput = z
	.object({
		imovel_id: z.uuid().nullish(),
		data_evento: z.iso.date(),
		origem: archiveOriginSchema,
		dados: propertyInput,
	})
	.strict();

/** Validated body to register an archive event. */
export type ArchiveEventInput = z.infer<typeof archiveEventInput>;

/** Body to reopen an archive event (`POST /api/arquivo/:id/reabrir`). `dados` replaces the stored snapshot when present. */
export const reopenArchiveEventInput = z.object({
	dados: propertyInput.optional(),
});
