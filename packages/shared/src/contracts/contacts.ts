import * as z from "zod";
import {
	contactRoleSchema,
	effectiveContactRoleSchema,
	personTypeSchema,
	linkRoleSchema,
} from "./enums";
import { propertySnapshot } from "./properties";

const nullableText = z.string().nullable();

/** Contact row as sent by the contact endpoints. */
export const contactRecord = z.object({
	id: z.uuid(),
	imobzi_id: nullableText.optional(),
	nome: z.string(),
	tipo_pessoa: personTypeSchema,
	telefone: nullableText,
	email: nullableText,
	cpf: nullableText,
	cnpj: nullableText,
	rg: nullableText,
	conjuge_nome: nullableText,
	papeis: z.array(contactRoleSchema),
	criado_por: z.uuid().nullable(),
	criado_em: z.string(),
	atualizado_em: z.string(),
});

/** Contact row as returned by the contact endpoints. */
export type ContactRecord = z.infer<typeof contactRecord>;

/** Body to create or edit a contact. Limits mirror `TAMANHO_MAXIMO` and the name rule in the controller. */
export const contactInput = z
	.object({
		nome: z.string().trim().min(2).max(160),
		tipo_pessoa: personTypeSchema.optional(),
		telefone: z.string().max(30).nullish(),
		email: z.string().max(150).nullish(),
		cpf: z.string().max(20).nullish(),
		cnpj: z.string().max(20).nullish(),
		rg: z.string().max(30).nullish(),
		conjuge_nome: z.string().max(160).nullish(),
		papeis: z.array(contactRoleSchema).optional(),
	})
	.strict();

/** Validated body to create or edit a contact. */
export type ContactInput = z.infer<typeof contactInput>;

/** Body of a contact note (`POST /api/contatos/:id/historico`). */
export const contactNoteInput = z.object({ texto: z.string().trim().min(1).max(2000) });

/** Body that links or unlinks a contact to a property (`POST /api/contatos/:id/vinculos`). */
export const contactLinkInput = z.object({
	imovel_id: z.uuid(),
	papel: linkRoleSchema,
	remover: z.boolean().optional(),
});

/** Validated body that links or unlinks a contact to a property. */
export type ContactLinkInput = z.infer<typeof contactLinkInput>;

/** Contact row in the search list: identity, roles and duplicate-conflict fields. */
export const contactListItem = z.object({
	id: z.uuid(),
	nome: z.string(),
	email: nullableText,
	telefone: nullableText,
	tipo_pessoa: personTypeSchema,
	criado_em: z.string(),
	papeis: z.array(effectiveContactRoleSchema),
	conflitos: z.array(z.string()),
});

/** Property linked to a contact, with the contact's roles on it. */
export const contactLinkedProperty = propertySnapshot.extend({
	papeis: z.array(linkRoleSchema),
});

/** One entry of a contact's history. `id` is a `bigint` column, so the API sends it as text. */
export const contactHistoryEntry = z.object({
	id: z.string(),
	campos: z.array(z.string()),
	texto: nullableText,
	criado_em: z.string(),
});

/** `GET /api/contatos/:id`: the contact with its effective roles, conflicts, linked properties and history. */
export const contactDetail = contactRecord.partial().extend({
	id: z.uuid(),
	nome: z.string(),
	criado_em: z.string(),
	atualizado_em: z.string(),
	papeis_efetivos: z.array(effectiveContactRoleSchema),
	conflitos: z.array(z.string()),
	imoveis: z.array(contactLinkedProperty),
	historico: z.array(contactHistoryEntry),
});

/** Type of a contact detail, as returned by `GET /api/contatos/:id`. */
export type ContactDetail = z.infer<typeof contactDetail>;

/** Contact as the forms and cards receive it: every column, optional where the API may omit it by profile. */
export const contactSnapshot = contactRecord.partial();

/** Type of a contact as forms and cards receive it. */
export type ContactSnapshot = z.infer<typeof contactSnapshot>;

/** Contact row after a create or update: the saved identity and the columns the write returns. */
export const contactSaved = contactRecord.partial().extend({
	id: z.uuid(),
	nome: z.string(),
});

/** Type of a contact as returned after a create or update. */
export type ContactSaved = z.infer<typeof contactSaved>;
