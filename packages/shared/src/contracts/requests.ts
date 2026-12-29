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
	motivo_recusa: z.string().nullable(),
	visto_em: z.string().nullable(),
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
	motivo_recusa: z.string().nullable(),
	visto_em: z.string().nullable(),
	criado_em: z.string(),
});

/** Deletion request row, joined with the requester and reviewer names. */
export type DeletionRequestRecord = z.infer<typeof deletionRequestRecord>;

/** Why an edit request can no longer be approved: the panel uses it to suggest the refusal reason. */
export const PROPERTY_CHANGED_MESSAGE =
	"O imóvel mudou depois da solicitação. Recuse-a, para não sobrescrever os dados atuais.";

/** Longest reason accepted when a request is refused. */
export const REFUSAL_REASON_MAX = 2000;

/**
 * Review decision for an edit or deletion request. The server stores `negar` as `negada`; a refusal
 * needs a reason, which the requester reads and nobody can change later.
 */
export const reviewInput = z.discriminatedUnion("decisao", [
	z.object({ decisao: z.literal("aprovar") }),
	z.object({
		decisao: z.literal("negar"),
		motivo: z.string().trim().min(1).max(REFUSAL_REASON_MAX),
	}),
]);

/** Decision sent by the reviewer. */
export type ReviewInput = z.infer<typeof reviewInput>;

/** Requests whose decision the requester has just seen (`.../vistas` of each kind). */
export const seenInput = z.object({ ids: z.array(z.uuid()).min(1).max(100) });

/** Requests of one kind: waiting for a decision, and decided but not yet seen by the requester. */
const requestCount = z.object({
	pendentes: z.number().int().nonnegative(),
	novas: z.number().int().nonnegative(),
});

/**
 * Numbers of the requests menu. Management counts the requests of the whole team and has no new
 * decisions; a broker counts only their own.
 */
export const requestCounts = z.object({ edicao: requestCount, exclusao: requestCount });

/** Numbers of the requests menu, by kind of request. */
export type RequestCounts = z.infer<typeof requestCounts>;

/** Body of a deletion request (`POST /api/imoveis/:id/solicitacoes-exclusao`). */
export const deletionRequestInput = z.object({ motivo: z.string().max(2000).optional() });

/** Approval state of an edit or deletion request. */
export type RequestStatus = z.infer<typeof requestStatusSchema>;
