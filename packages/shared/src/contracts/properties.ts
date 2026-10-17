import * as z from "zod";

import { propertyStageSchema, propertyStatusSchema, purposeSchema, stateSchema } from "./enums";
import { propertyDetailsSchema } from "./property-details";

/**
 * Numeric columns: `pg` returns `numeric` values as strings (no type parser is
 * configured), so the API sends them as strings or null.
 */
const numericText = z.string().nullable();
const nullableText = z.string().nullable();

/** Property row as sent by the list and detail endpoints. Every column is typed. */
export const propertyRecord = z.object({
	id: z.uuid(),
	codigo_referencia: z.string(),
	titulo: nullableText,
	descricao: nullableText,
	tipo_imovel: z.string(),
	finalidade: purposeSchema,
	status: propertyStatusSchema,
	cep: nullableText,
	logradouro: nullableText,
	numero: nullableText,
	complemento: nullableText,
	bairro: nullableText,
	cidade: nullableText,
	estado: stateSchema.nullable(),
	latitude: numericText,
	longitude: numericText,
	valor_venda: numericText,
	valor_aluguel: numericText,
	valor_condominio: numericText,
	valor_iptu: numericText,
	valor_temporada: numericText,
	area_util: numericText,
	area_total: numericText,
	area_terreno: numericText,
	quartos: z.number().int().nullable(),
	suites: z.number().int().nullable(),
	banheiros: z.number().int().nullable(),
	vagas_garagem: z.number().int().nullable(),
	andar: z.number().int().nullable(),
	andares: z.number().int().nullable(),
	elevadores: z.number().int().nullable(),
	ano_construcao: z.number().int().nullable(),
	mobiliado: z.boolean().nullable(),
	aceita_pet: z.boolean().nullable(),
	em_condominio: z.boolean().nullable(),
	tem_placa: z.boolean().nullable(),
	destaque: z.boolean().nullable(),
	publicado_site: z.boolean().nullable(),
	publicar_portais: z.boolean().nullable(),
	mostrar_valor_site: z.boolean().nullable(),
	visivel_corretores: z.boolean().nullable(),
	privado: z.boolean().nullable(),
	ativo: z.boolean().nullable(),
	exclusividade: z.boolean().nullable(),
	exclusividade_captacao: z.boolean().nullable(),
	exclusividade_venda: z.boolean().nullable(),
	slug: nullableText,
	titulo_site: nullableText,
	meta_descricao_site: nullableText,
	link_anuncio_externo: nullableText,
	codigo_alternativo: nullableText,
	quadra_bloco: nullableText,
	nome_condominio: nullableText,
	numero_apartamento: nullableText,
	medida_frente: numericText,
	medida_fundo: numericText,
	medida_direita: numericText,
	medida_esquerda: numericText,
	medida_raio: numericText,
	unidade_medida_terreno: nullableText,
	parcelas_iptu: z.number().int().nullable(),
	situacao: propertyStageSchema.nullable(),
	imobzi_id: nullableText,
	criado_por: z.uuid().nullable(),
	criado_em: z.string(),
	atualizado_em: z.string(),
	dados_complementares: propertyDetailsSchema,
});

/** Property row as returned by the API. */
export type PropertyRecord = z.infer<typeof propertyRecord>;

/** Feature attached to a property (`features` row). */
export const featureRecord = z.object({
	codigo: z.string(),
	nome: z.string(),
	categoria: z.string(),
	grupo: nullableText,
	grupos_tipo: z.array(z.string()),
	ordem: z.number().int(),
	ativo: z.boolean(),
});

/** Photo row in a property gallery. */
export const photoRecord = z.object({
	id: z.uuid(),
	url: z.string(),
	ordem: z.number().int(),
	is_capa: z.boolean(),
	titulo: nullableText,
});

/** Property detail: the row plus its gallery and features. */
export const propertyDetail = propertyRecord.extend({
	fotos: z.array(photoRecord),
	caracteristicas: z.array(featureRecord),
});

/** Property detail: the row with its gallery and feature codes. */
export type PropertyDetail = z.infer<typeof propertyDetail>;

/** One owner of a property (`imovel_proprietarios`): contact id and share, above 0 up to 100 with at most two decimals. */
export const propertyOwnerShare = z.object({
	id: z.uuid(),
	percentual: z.number().positive().max(100).multipleOf(0.01),
});

/** Type of one owner share in a property body. */
export type PropertyOwnerShare = z.infer<typeof propertyOwnerShare>;

/**
 * Owners of a property, replacing the stored list: distinct contacts whose shares add up to 100,
 * or an empty list to remove every owner.
 */
export const propertyOwnersInput = z
	.array(propertyOwnerShare)
	.max(30)
	.refine((donos) => new Set(donos.map((dono) => dono.id)).size === donos.length, {
		message: "Cada proprietário aparece uma só vez.",
	})
	.refine(
		(donos) =>
			donos.length === 0 ||
			Math.abs(donos.reduce((soma, dono) => soma + dono.percentual, 0) - 100) < 0.001,
		{ message: "As participações dos proprietários devem somar 100%." },
	);

/**
 * Body to create or edit a property. Field types and limits mirror `validacoes/imovel.ts`.
 * Required-field rules (address, purpose, price) stay in core (T09); this schema only types the body.
 */
export const propertyInput = z
	.object({
		titulo: z.string().max(100).nullish(),
		descricao: z.string().max(50000).nullish(),
		tipo_imovel: z.string().max(50).nullish(),
		finalidade: purposeSchema.nullish(),
		status: propertyStatusSchema.nullish(),
		cep: z.string().max(9).nullish(),
		logradouro: z.string().max(200).nullish(),
		numero: z.string().max(20).nullish(),
		complemento: z.string().max(100).nullish(),
		bairro: z.string().max(100).nullish(),
		cidade: z.string().max(100).nullish(),
		estado: z.string().max(2).nullish(),
		nome_condominio: z.string().max(150).nullish(),
		numero_apartamento: z.string().max(20).nullish(),
		latitude: z.number().min(-90).max(90).nullish(),
		longitude: z.number().min(-180).max(180).nullish(),
		quartos: z.number().int().nonnegative().nullish(),
		suites: z.number().int().nonnegative().nullish(),
		banheiros: z.number().int().nonnegative().nullish(),
		vagas_garagem: z.number().int().nonnegative().nullish(),
		andar: z.number().int().nullish(),
		ano_construcao: z.number().int().nullish(),
		valor_venda: z.number().nonnegative().nullish(),
		valor_aluguel: z.number().nonnegative().nullish(),
		valor_temporada: z.number().nonnegative().nullish(),
		valor_condominio: z.number().nonnegative().nullish(),
		valor_iptu: z.number().nonnegative().nullish(),
		area_util: z.number().nonnegative().nullish(),
		area_total: z.number().nonnegative().nullish(),
		area_terreno: z.number().nonnegative().multipleOf(0.01).nullish(),
		situacao: propertyStageSchema.nullish(),
		mobiliado: z.boolean().nullish(),
		aceita_pet: z.boolean().nullish(),
		publicado_site: z.boolean().nullish(),
		visivel_corretores: z.boolean().nullish(),
		destaque: z.boolean().nullish(),
		em_condominio: z.boolean().nullish(),
		tem_placa: z.boolean().nullish(),
		mostrar_valor_site: z.boolean().nullish(),
		exclusividade_captacao: z.boolean().nullish(),
		exclusividade_venda: z.boolean().nullish(),
		publicar_portais: z.boolean().nullish(),
		dados_complementares: propertyDetailsSchema.nullish(),
		proprietarios: propertyOwnersInput.optional(),
		caracteristicas: z.array(z.string()).max(200).optional(),
		fotos: z.array(z.url()).max(100).optional(),
	})
	.strict();

/** Validated body to create a property; required-field rules are enforced in core. */
export type PropertyInput = z.infer<typeof propertyInput>;

/** Edit body: every field optional, same rules. */
export const propertyUpdateInput = propertyInput.partial();

/** Validated body to edit a property: every field optional, same rules as creation. */
export type PropertyUpdateInput = z.infer<typeof propertyUpdateInput>;

/** Filters accepted by the property list (`GET /api/imoveis`). */
export const propertyListQuery = z.object({
	busca: z.string().max(200).optional(),
	status: z.union([propertyStatusSchema, z.literal("todos")]).optional(),
	finalidade: purposeSchema.optional(),
	tipo: z.string().max(60).optional(),
	page: z.coerce.number().int().min(1).optional(),
	limit: z.coerce.number().int().min(1).max(100).optional(),
});

/** Validated query string of the property list. */
export type PropertyListQuery = z.infer<typeof propertyListQuery>;

/**
 * Photo inside a snapshot. Writers differ: a closing stores `{ url, titulo }`, a manually
 * registered event `{ url, is_capa }`, imports a plain URL, and a gallery copy the full record.
 */
export const snapshotPhoto = z.union([
	z.string(),
	z.object({
		url: z.string(),
		id: z.string().optional(),
		titulo: z.string().nullable().optional(),
		ordem: z.number().int().optional(),
		is_capa: z.boolean().optional(),
	}),
]);

/**
 * Property as seen in lists and snapshots: every field optional, because the API
 * omits fields by profile and archived snapshots keep only the fields that existed then.
 */

export const propertySnapshot = propertyRecord.partial().extend({
	fotos: z.array(snapshotPhoto).optional(),
	caracteristicas: z.array(z.string()).optional(),
	caracteristicas_detalhes: z
		.array(
			z.object({
				codigo: z.string(),
				nome: z.string(),
				categoria: z.string(),
				grupo: z.string().nullable(),
			}),
		)
		.optional(),
	foto_capa: z.string().nullable().optional(),
});

/** Numeric value inside a stored snapshot: JSON keeps the number the client sent. */
const numericJson = z.union([z.string(), z.number()]).nullable();

/** Snapshot of a property as stored in an archive event: numbers are JSON numbers, not `numeric` text. */
export const propertySnapshotJson = propertySnapshot.extend({
	valor_venda: numericJson.optional(),
	valor_aluguel: numericJson.optional(),
	valor_temporada: numericJson.optional(),
	valor_condominio: numericJson.optional(),
	valor_iptu: numericJson.optional(),
	area_util: numericJson.optional(),
	area_total: numericJson.optional(),
	area_terreno: numericJson.optional(),
	latitude: numericJson.optional(),
	longitude: numericJson.optional(),
});

/** Type of a property as lists and archived snapshots carry it. */
export type PropertySnapshot = z.infer<typeof propertySnapshot>;

/** Type of a feature entry in the catalog or on a property file. */
export type FeatureRecord = z.infer<typeof featureRecord>;

/** Type of a gallery photo row (`imovel_fotos`). */
export type PhotoRecord = z.infer<typeof photoRecord>;

/** Type of a property snapshot whose numeric fields may be JSON numbers or `numeric` text. */
export type PropertySnapshotJson = z.infer<typeof propertySnapshotJson>;
