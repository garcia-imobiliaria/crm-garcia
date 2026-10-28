import * as z from "zod";

import { requestStatusSchema } from "./enums";

/** Edit request row (`solicitacoes_edicao`). `changes` and `baseline` are property field snapshots. */
export const editRequestRecord = z.object({
	id: z.uuid(),
	imovel_id: z.uuid().nullable(),
	titulo_imovel: z.string(),
	solicitado_por: z.uuid(),
	solicitante: z.string().nullable(),
	alteracoes: z.record(z.string(), z.unknown()),
	base: z.record(z.string(), z.unknown()),
	status: requestStatusSchema,
	criado_em: z.string(),
	revisado_por: z.uuid().nullable(),
	revisor: z.string().nullable(),
	revisado_em: z.string().nullable(),
});

/** Edit request row, joined with the requester and reviewer names. */
export type EditRequestRecord = z.infer<typeof editRequestRecord>;

/** Deletion request row (`solicitacoes_exclusao`). */
export const deletionRequestRecord = z.object({
	id: z.uuid(),
	imovel_id: z.uuid().nullable(),
	codigo_referencia: z.string(),
	titulo_imovel: z.string(),
	solicitado_por: z.uuid(),
	motivo: z.string().nullable(),
	status: requestStatusSchema,
	solicitante: z.string().nullable(),
	revisado_por: z.uuid().nullable(),
	revisor: z.string().nullable(),
	revisado_em: z.string().nullable(),
	criado_em: z.string(),
});

/** Deletion request row, joined with the requester and reviewer names. */
export type DeletionRequestRecord = z.infer<typeof deletionRequestRecord>;

/** Review decision for an edit or deletion request. The server stores `negar` as `negada`. */
export const reviewInput = z.object({ decisao: z.enum(["aprovar", "negar"]) });

/** Body of a deletion request (`POST /api/imoveis/:id/solicitacoes-exclusao`). */
export const deletionRequestInput = z.object({ motivo: z.string().max(2000).optional() });

/** Approval state of an edit or deletion request. */
export type RequestStatus = z.infer<typeof requestStatusSchema>;
