import * as z from "zod";

import { documentRecord } from "./media";
import { featureRecord, photoRecord, propertyRecord } from "./properties";

const numericText = z.string().nullable();

/** Quality score of a listing: the weighted checklist used to show missing items. */
export const listingQuality = z.object({
	percentual: z.number().int().min(0).max(100),
	fotos_minimas: z.number().int().nonnegative(),
	pendencias: z.array(z.object({ codigo: z.string(), nome: z.string(), peso: z.number() })),
	pesos: z.record(z.string(), z.number()),
});

/** Market comparison for one modality: sample sizes and average price per square metre (as text). */
export const marketComparison = z.object({
	amostra_cidade: z.number().int().nonnegative(),
	cidade: numericText,
	amostra_bairro: z.number().int().nonnegative(),
	bairro: numericText,
});

/** Closing shown on the property file (a sale or rental registered in the archive). */
export const propertyClosing = z.object({
	id: z.uuid(),
	data_evento: z.iso.date(),
	comissao: numericText,
	modalidade: z.string().nullable(),
	valor_venda: numericText,
	valor_aluguel: numericText,
});

/** One entry of the property change history. */
export const propertyHistoryEntry = z.object({
	campos: z.array(z.string()),
	criado_em: z.string(),
});

/** Owner shown on the property file, with the name resolved from the contacts table. */
export const propertyOwnerSummary = z.object({
	id: z.uuid(),
	nome: z.string(),
	percentual: numericText.optional(),
});

/** A daily count of the site, added up. */
export const accessCount = z.object({
	total: z.number().int().nonnegative(),
	ultimos_30_dias: z.number().int().nonnegative(),
});

/** Visits and contact taps of a property on the site. */
export const propertyAccesses = z.object({
	visualizacoes: accessCount,
	contatos: accessCount,

	/** Day the site started counting (`YYYY-MM-DD`); null before the first visit. */
	desde: z.iso.date().nullable(),
});

/** Type of the visits and contact taps of a property. */
export type PropertyAccesses = z.infer<typeof propertyAccesses>;

/** Full property file (`GET /api/imoveis/:id`): the row plus gallery, features, history, owners, closings, quality score and market comparison. Role-dependent omissions are optional, as in `propertyRecord`. */
export const propertyFile = propertyRecord.partial().extend({
	id: z.uuid(),
	fotos: z.array(photoRecord),
	caracteristicas: z.array(z.string()),
	caracteristicas_detalhes: z.array(featureRecord).optional(),
	historico: z.array(propertyHistoryEntry).optional(),
	proprietarios: z.array(propertyOwnerSummary).optional(),
	responsaveis: z
		.object({ captador: z.string().nullable(), corretor: z.string().nullable() })
		.optional(),
	fechamentos: z.array(propertyClosing).optional(),
	qualidade: listingQuality.optional(),
	qualidade_documental: z
		.object({ percentual: z.number().int(), aplicaveis: z.array(z.string()) })
		.optional(),
	documentos: z.array(documentRecord).optional(),
	acesso_documentos: z.boolean().optional(),
	pode_baixar_contrato: z.boolean().optional(),
	valor_referencia_venda: numericText.optional(),
	comparacoes: z.record(z.string(), marketComparison).optional(),
	acessos: propertyAccesses.optional(),
	foto_capa: z.string().nullable().optional(),
	data_evento: z.string().optional(),
	origem: z.string().optional(),

	/**
	 * Only for a broker: requests waiting for a decision that would make a new one be refused. An
	 * edit is the broker's own; a deletion may be anyone's.
	 */
	pedidos_pendentes: z.object({ edicao: z.boolean(), exclusao: z.boolean() }).optional(),
});

/** Type of the full property file returned by `GET /api/imoveis/:id`. */
export type PropertyFile = z.infer<typeof propertyFile>;

/** Type of a closing shown on a property file. */
export type PropertyClosing = z.infer<typeof propertyClosing>;

/** Type of the listing quality score. */
export type ListingQuality = z.infer<typeof listingQuality>;

/** Type of one market comparison (per modality). */
export type MarketComparison = z.infer<typeof marketComparison>;
