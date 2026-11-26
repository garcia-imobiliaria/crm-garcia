import * as z from "zod";

import { archiveOriginSchema } from "./enums";
import { photoRecord, propertyInput, propertyOwnerShare, propertySnapshotJson } from "./properties";

const numericText = z.string().nullable();

/**
 * Snapshot stored in an archive event. A manually registered event keeps the owners entered with
 * it (contact id and share); a closing never copies them.
 */
export const archiveSnapshot = propertySnapshotJson.extend({
	proprietarios: z.array(propertyOwnerShare).optional(),
});

/**
 * Archive event row: a snapshot of a property at the time of a deal, with its photos as they were
 * (rows that never change; the snapshot itself holds none).
 */
export const archiveEventRecord = z.object({
	id: z.uuid(),
	imovel_id: z.uuid().nullable(),
	dados: archiveSnapshot,
	fotos: z.array(photoRecord),
	data_evento: z.iso.date(),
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

/**
 * One archive event in the list. The API spreads the stored property snapshot into the item
 * next to the event's id, date, origin and property, and adds the cover photo. Authorship,
 * commission and reopening are only on the detail (`archiveEventRecord`).
 */
export const archiveListItem = propertySnapshotJson.extend({
	...archiveEventRecord.pick({ id: true, data_evento: true, origem: true, imovel_id: true }).shape,
	dados: propertySnapshotJson.optional(),
	foto_capa: z.string().nullable().optional(),
});
