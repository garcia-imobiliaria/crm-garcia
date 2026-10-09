import * as z from "zod";
import { formOptions } from "./catalog";
import { contactRecord } from "./contacts";
import { archiveEventRecord } from "./archive";
import { deletionRequestRecord, editRequestRecord } from "./requests";
import { featureRecord, propertyDetail, propertyRecord } from "./properties";
import { sessionUser } from "./auth";
import { createdUser } from "./users";
import { geocodingResult } from "./public";
import { paginatedEnvelope, successEnvelope } from "./envelope";

/**
 * Role-dependent presentation: the API omits some property fields for certain
 * profiles (marketing never sees exact addresses; private owner data is removed
 * for non-owners). Those fields are therefore optional here, not missing by mistake.
 */
export const propertyListItem = propertyRecord.partial().loose();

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
export const propertyDetailResponse = successEnvelope(
	propertyDetail
		.partial()
		.loose()
		.extend({
			id: z.uuid(),
			fotos: propertyDetail.shape.fotos,
			caracteristicas: z.array(z.string()),
			caracteristicas_detalhes: z.array(featureRecord).optional(),
		}),
);

/**
 * Success body of `POST /api/imoveis` (201, `dados` is the created property) and
 * `PUT /api/imoveis/:id` (200 with the applied property, or 202 with `pendente` when the
 * change became an edit request).
 */
export const propertyWriteResponse = z.object({
	sucesso: z.literal(true),
	dados: propertyRecord.partial().loose().optional(),
	pendente: z.literal(true).optional(),
});

/** `GET /api/caracteristicas`: feature catalog and its categories. */
export const featureCatalogResponse = z.object({
	sucesso: z.literal(true),
	dados: z.array(featureRecord),
	tipos: z.record(z.string(), z.array(z.string())),
});

/** `GET /api/opcoes-cadastro`. */
export const formOptionsResponse = formOptions;

/** `GET /api/me` and login success. */
export const meResponse = successEnvelope(sessionUser);

/** `POST /api/usuarios` success. */
export const createUserResponse = successEnvelope(createdUser);

/** Paginated lists of contacts, requests and archive events. */
export const contactListResponse = paginatedEnvelope(contactRecord.partial().loose());

/** Paginated list of edit requests. */
export const editRequestListResponse = paginatedEnvelope(editRequestRecord);

/** Paginated list of deletion requests. */
export const deletionRequestListResponse = paginatedEnvelope(deletionRequestRecord);

/** Paginated list of archive events, summarized for the list view. */
export const archiveListResponse = paginatedEnvelope(
	archiveEventRecord.pick({ id: true, imovel_id: true, data_evento: true, origem: true }).loose(),
);

/** `GET /api/contatos/:id`. */
export const contactDetailResponse = successEnvelope(contactRecord.partial().loose());

/** `GET /api/arquivo/:id`. */
export const archiveDetailResponse = successEnvelope(archiveEventRecord);

/** `POST /api/geocodificacao`. */
export const geocodingResponse = geocodingResult;

/** Badge counters in the panel header. */
export const countResponse = z
	.object({ sucesso: z.literal(true), total: z.number().int().nonnegative().optional() })
	.loose();
