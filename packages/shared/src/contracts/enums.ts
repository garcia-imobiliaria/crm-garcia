import * as z from "zod";

/** Account roles (perfis). */
export const PERFIS = ["administrador", "gerente", "corretor", "marketing", "financeiro"] as const;

/** Account role; one of `PERFIS`. */
export type Perfil = (typeof PERFIS)[number];

/** Zod schema for account roles. */
export const perfilSchema = z.enum(PERFIS);

/**
 * Type guard for account roles, used to validate untrusted input.
 *
 * @param valor - Value to check.
 *
 * @returns True when `valor` is one of `PERFIS`.
 */
export function ehPerfil(valor: unknown): valor is Perfil {
	return PERFIS.some((perfil) => perfil === valor);
}

/** Property availability. */
export const PROPERTY_STATUSES = [
	"disponivel",
	"reservado",
	"alugado",
	"vendido",
	"inativo",
] as const;

/** Zod schema for property availability. */
export const propertyStatusSchema = z.enum(PROPERTY_STATUSES);

/** Construction stage (`imoveis.situacao`), checked by the database. */
export const PROPERTY_STAGES = ["lancamento", "em_construcao", "pronto"] as const;

/** Zod schema for the construction stage. */
export const propertyStageSchema = z.enum(PROPERTY_STAGES);

/** Construction stage; one of `PROPERTY_STAGES`. */
export type PropertyStage = z.infer<typeof propertyStageSchema>;

/** Business modality, as stored: single values and combinations joined with `_`. */
export const PURPOSES = [
	"venda",
	"aluguel",
	"venda_aluguel",
	"temporada",
	"venda_temporada",
	"aluguel_temporada",
	"venda_aluguel_temporada",
] as const;

/** Zod schema for the business modality, including combinations joined with `_`. */
export const purposeSchema = z.enum(PURPOSES);

/** Base property types offered by the form. */
export const PROPERTY_TYPES = [
	"apartamento",
	"casa",
	"terreno",
	"sala_comercial",
	"galpao",
	"rural",
] as const;

/** Contact person type. */
export const personTypeSchema = z.enum(["fisica", "juridica"]);

/** Contact roles. */
export const CONTACT_ROLES = [
	"lead",
	"proprietario",
	"inquilino",
	"fiador",
	"comprador",
	"corretor",
	"captador",
	"outro",
] as const;

/** Zod schema for the roles a contact can have. */
export const contactRoleSchema = z.enum(CONTACT_ROLES);

/**
 * Roles the API derives for a contact: the stored ones plus `interessado`, which comes from a
 * property link (`contato_imoveis.papel`) and is never stored on the contact itself.
 */
export const effectiveContactRoleSchema = z.enum([...CONTACT_ROLES, "interessado"]);

/** Role of a contact linked to a property. */
export const linkRoleSchema = z.enum(["inquilino", "fiador", "interessado", "comprador"]);

/**
 * Role of a contact on one property: owner, captador or broker (from the property itself) or a
 * link role (`contato_imoveis.papel`).
 */
export const propertyContactRoleSchema = z.enum([
	"proprietario",
	"captador",
	"corretor",
	...linkRoleSchema.options,
]);

/** Approval state of edit and deletion requests. */
export const requestStatusSchema = z.enum(["pendente", "aprovada", "negada"]);

/** Origin of an archive event. */
export const archiveOriginSchema = z.enum(["imobiliaria", "concorrente", "externo"]);

/** Kinds of property documents. */
export const DOCUMENT_KINDS = [
	"termo_venda",
	"termo_locacao",
	"overlay",
	"ficha_cadastral",
	"contrato",
	"inteiro_teor",
	"outros",
] as const;

/** Zod schema for the kinds of property documents. */
export const documentKindSchema = z.enum(DOCUMENT_KINDS);

/** Categories of the feature catalog. */
export const featureCategorySchema = z.enum(["imovel", "condominio", "gerais"]);

/** Brazilian state codes accepted in addresses. */
export const UF = [
	"AC",
	"AL",
	"AP",
	"AM",
	"BA",
	"CE",
	"DF",
	"ES",
	"GO",
	"MA",
	"MT",
	"MS",
	"MG",
	"PA",
	"PB",
	"PR",
	"PE",
	"PI",
	"RJ",
	"RN",
	"RS",
	"RO",
	"RR",
	"SC",
	"SP",
	"SE",
	"TO",
] as const;

/** Zod schema for Brazilian state codes. */
export const stateSchema = z.enum(UF);

/** Property availability, inferred from `propertyStatusSchema`. */
export type PropertyStatus = z.infer<typeof propertyStatusSchema>;

/** Business modality, inferred from `purposeSchema`. */
export type Purpose = z.infer<typeof purposeSchema>;

/** Contact role, inferred from `contactRoleSchema`. */
export type ContactRole = z.infer<typeof contactRoleSchema>;
