import * as z from "zod";

import { archiveEventRecord, archiveListItem } from "./archive";
import { sessionUser } from "./auth";
import { formOptions } from "./catalog";
import {
	contactAccessUser,
	contactDetail,
	contactDocumentRecord,
	contactListItem,
	contactSpouse,
} from "./contacts";
import { failureEnvelope, paginatedEnvelope, successEnvelope } from "./envelope";
import { featureRecord, photoRecord, propertyRecord } from "./properties";
import { propertyFile } from "./property-file";
import { geocodingResult } from "./public";
import { deletionRequestRecord, editRequestRecord, requestCounts } from "./requests";
import { createdUser, userRecord } from "./users";

/**
 * Role-dependent presentation: the API omits some property fields for certain
 * profiles (marketing never sees exact addresses; private owner data is removed
 * for non-owners). Those fields are therefore optional here, not missing by mistake.
 */
export const propertyListItem = propertyRecord.partial().extend({
	id: z.uuid(),
	foto_capa: z.string().nullable().optional(),
});

/** `GET /api/imoveis`: paginated list plus the location summary. */
export const propertyListResponse = z.object({
	sucesso: z.literal(true),
	dados: z.array(propertyListItem),
	page: z.number().int(),
	limit: z.number().int(),
	total: z.number().int().nonnegative(),
	total_paginas: z.number().int().nonnegative(),
	localizacao: z.object({ com: z.number().int(), sem: z.number().int() }).loose().optional(),
});

/** `GET /api/imoveis/:id`. */
export const propertyDetailResponse = successEnvelope(propertyFile);

/**
 * Success body of `POST /api/imoveis` (201, `dados` is the created property) and
 * `PUT /api/imoveis/:id` (200 with the applied property, or 202 with `pendente` when the
 * change became an edit request).
 */
export const propertyWriteResponse = z.union([
	successEnvelope(propertyRecord.partial()),
	z.object({
		sucesso: z.literal(true),
		pendente: z.literal(true),
		solicitacao_id: z.uuid(),
		mensagem: z.string(),
	}),
]);

/** `GET /api/caracteristicas`: feature catalog and its categories. */
export const featureCatalogResponse = z.object({
	sucesso: z.literal(true),
	dados: z.array(featureRecord),
	tipos: z.array(z.object({ valor: z.string(), grupo: z.string().nullable() })),
});

/** `GET /api/opcoes-cadastro`. */
export const formOptionsResponse = formOptions;

/** `GET /api/me` and login success. */
export const meResponse = successEnvelope(sessionUser);

/** `POST /api/usuarios` success. */
export const createUserResponse = successEnvelope(createdUser);

/** `GET /api/usuarios`: every account, active or not, by name. */
export const userListResponse = successEnvelope(z.array(userRecord));

/** `PUT /api/usuarios/:id`: the account as saved. */
export const userResponse = successEnvelope(userRecord);

/** Paginated lists of contacts, requests and archive events. */
export const contactListResponse = paginatedEnvelope(contactListItem);

/** Paginated list of edit requests. */
export const editRequestListResponse = paginatedEnvelope(editRequestRecord);

/** Paginated list of deletion requests. */
export const deletionRequestListResponse = paginatedEnvelope(deletionRequestRecord);

/** `GET /api/solicitacoes/contagens`. */
export const requestCountsResponse = successEnvelope(requestCounts);

/** `POST /api/solicitacoes-edicao/vistas` and `POST /api/solicitacoes-exclusao/vistas`: how many decisions became seen. */
export const seenResponse = successEnvelope(z.object({ vistas: z.number().int().nonnegative() }));

/** Paginated list of archive events, summarized for the list view. */
export const archiveListResponse = paginatedEnvelope(archiveListItem);

/** `GET /api/contatos/:id`. */
export const contactDetailResponse = successEnvelope(contactDetail);

/** `GET /api/contatos/:id/documentos`: the contact's documents, newest first. */
export const contactDocumentListResponse = successEnvelope(z.array(contactDocumentRecord));

/** `POST /api/contatos/:id/documentos` (201): the attached document. */
export const contactDocumentCreatedResponse = successEnvelope(contactDocumentRecord);

/** `GET /api/contatos/:id/conjuges`. */
export const contactSpouseResponse = successEnvelope(contactSpouse);

/** `GET /api/contatos-acessos`: users that can be granted access to a contact. */
export const contactAccessUsersResponse = successEnvelope(z.array(contactAccessUser));

/** `GET /api/arquivo/:id`. */
export const archiveDetailResponse = successEnvelope(archiveEventRecord);

/** `POST /api/geocodificacao`. */
export const geocodingResponse = geocodingResult;

/** Badge counters in the panel header. */
export const countResponse = z
	.object({ sucesso: z.literal(true), total: z.number().int().nonnegative().optional() })
	.loose();

/** Type of the property list response (`GET /api/imoveis`). */
export type PropertyListResponse = z.infer<typeof propertyListResponse>;

/** Type of the archive list response (`GET /api/arquivo`). */
export type ArchiveListResponse = z.infer<typeof archiveListResponse>;

/** Type of the feature catalog response (`GET /api/caracteristicas`). */
export type FeatureCatalogResponse = z.infer<typeof featureCatalogResponse>;

/** Type of the edit request list response. */
export type EditRequestListResponse = z.infer<typeof editRequestListResponse>;

/** Type of the deletion request list response. */
export type DeletionRequestListResponse = z.infer<typeof deletionRequestListResponse>;

/** Type of the body returned when a property is created or updated. */
export type PropertyWriteResponse = z.infer<typeof propertyWriteResponse>;

/** Success body of the gallery endpoints (upload, reorder, rename, remove): the full gallery, cover first. */
export const galleryResponse = successEnvelope(z.array(photoRecord));

/** Gallery endpoints answer with the gallery or with a failure message. */
export const galleryAnswer = z.union([galleryResponse, failureEnvelope]);

/**
 * `POST /api/imoveis` (201): the created property, always with its id. When the form picked the id
 * and an earlier submission already stored it, the answer is 200 with `repetido` and only the id:
 * the stored property is left as it was.
 */
export const propertyCreatedResponse = successEnvelope(
	propertyRecord.partial().extend({ id: z.uuid() }),
).extend({ repetido: z.literal(true).optional() });
