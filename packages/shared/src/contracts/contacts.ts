import * as z from "zod";

import {
	contactRoleSchema,
	effectiveContactRoleSchema,
	linkRoleSchema,
	personTypeSchema,
	propertyContactRoleSchema,
} from "./enums";
import { propertySnapshot } from "./properties";

const nullableText = z.string().nullable();

/** Gender of a person contact; the form also offers "not informed". */
export const CONTACT_SEXES = ["masculino", "feminino", "outro", "nao_informado"] as const;

/** Zod schema for the gender of a contact. */
export const contactSexSchema = z.enum(CONTACT_SEXES);

/** Fields of a contact's address (`contatos.endereco`). */
export const CONTACT_ADDRESS_FIELDS = [
	"pais",
	"cep",
	"logradouro",
	"numero",
	"complemento",
	"bairro",
	"cidade",
	"estado",
] as const;

/** Fields of a contact's bank account and Pix key (`contatos.dados_bancarios`). */
export const CONTACT_BANK_FIELDS = [
	"banco",
	"agencia",
	"conta",
	"tipo",
	"titular",
	"documento",
	"pix_tipo",
	"pix",
	"repasse_metodo",
] as const;

/** Longest value of an address or bank field, as the API accepts it. */
export const CONTACT_FIELD_MAX = 180;

/** Qualification of a person used in contracts: free text, set on the contact or completed by a contract. */
export const CONTACT_QUALIFICATION_FIELDS = [
	"nacionalidade",
	"estado_civil",
	"profissao",
	"orgao_expedidor",
] as const;

/** Longest qualification value the API accepts. */
export const CONTACT_QUALIFICATION_MAX = 200;

/** Most phones one contact can have. */
export const CONTACT_PHONES_MAX = 10;

/** Stored address of a contact: the filled fields only. */
export const contactAddress = z.partialRecord(
	z.enum(CONTACT_ADDRESS_FIELDS),
	z.string().max(CONTACT_FIELD_MAX),
);

/** Stored bank account and Pix key of a contact: the filled fields only. */
export const contactBankData = z.partialRecord(
	z.enum(CONTACT_BANK_FIELDS),
	z.string().max(CONTACT_FIELD_MAX),
);

/** One stored phone: the number in international format and, when chosen, its country code. */
export const contactPhone = z.object({
	numero: z.string(),
	ddi: z.string().optional(),
});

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
	nacionalidade: nullableText,
	estado_civil: nullableText,
	profissao: nullableText,
	orgao_expedidor: nullableText,
	papeis: z.array(contactRoleSchema),
	sexo: contactSexSchema.nullable(),
	telefones: z.array(contactPhone),
	endereco: contactAddress,
	dados_bancarios: contactBankData,
	privado: z.boolean(),
	acesso_usuarios: z.array(z.uuid()),
	bloqueados: z.array(z.uuid()),
	criado_por: z.uuid().nullable(),
	criado_em: z.string(),
	atualizado_em: z.string(),
});

/** Contact row as returned by the contact endpoints. */
export type ContactRecord = z.infer<typeof contactRecord>;

/** Text field of an address or bank object in a request: empty or missing values are dropped. */
const inputField = z.string().max(CONTACT_FIELD_MAX).nullish();

/**
 * Body to create or edit a contact. Limits mirror `TAMANHO_MAXIMO` and the name rule in the
 * controller. Roles are not written: they come from property links (and `lead` from imports).
 */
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
		nacionalidade: z.string().max(CONTACT_QUALIFICATION_MAX).nullish(),
		estado_civil: z.string().max(CONTACT_QUALIFICATION_MAX).nullish(),
		profissao: z.string().max(CONTACT_QUALIFICATION_MAX).nullish(),
		orgao_expedidor: z.string().max(CONTACT_QUALIFICATION_MAX).nullish(),
		sexo: contactSexSchema.nullish(),
		telefones: z
			.array(
				z.object({
					numero: z.string().regex(/^\+?[0-9() .-]{8,25}$/),
					ddi: z
						.string()
						.regex(/^[1-9][0-9]{0,2}$/)
						.optional(),
				}),
			)
			.max(CONTACT_PHONES_MAX)
			.optional(),
		endereco: z
			.object({
				pais: inputField,
				cep: inputField,
				logradouro: inputField,
				numero: inputField,
				complemento: inputField,
				bairro: inputField,
				cidade: inputField,
				estado: inputField,
			})
			.strict()
			.optional(),
		dados_bancarios: z
			.object({
				banco: inputField,
				agencia: inputField,
				conta: inputField,
				tipo: inputField,
				titular: inputField,
				documento: inputField,
				pix_tipo: inputField,
				pix: inputField,
				repasse_metodo: z.enum(["transferencia", "pix", "dinheiro", "cheque", "boleto"]).nullish(),
			})
			.strict()
			.optional(),
		privado: z.boolean().optional(),
		acesso_usuarios: z.array(z.uuid()).max(100).optional(),
		bloqueados: z.array(z.uuid()).max(100).optional(),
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
	tem_foto: z.boolean(),
	possui_conjuge: z.boolean(),
});

/** Kinds of personal and business links between two contacts, read as "this contact is <tipo> of the other". */
export const CONTACT_RELATION_TYPES = [
	"irmao",
	"irma",
	"pai",
	"mae",
	"filho",
	"filha",
	"avo",
	"avo_feminina",
	"neto",
	"neta",
	"conjuge",
	"namoro",
	"empresa",
	"socio",
	"outro",
] as const;

/** Zod schema for the kind of link between two contacts. */
export const contactRelationTypeSchema = z.enum(CONTACT_RELATION_TYPES);

/** Body that adds or removes a link between two contacts (`POST /api/contatos/:id/relacoes`). */
export const contactRelationInput = z.object({
	contato_id: z.uuid(),
	tipo: contactRelationTypeSchema,
	remover: z.boolean().optional(),
});

/** Link between two contacts as the contact file shows it, with the other contact's name. */
export const contactRelation = z.object({
	id: z.uuid(),
	tipo: contactRelationTypeSchema,
	origem: z.uuid(),
	destino: z.uuid(),
	contato_id: z.uuid(),
	nome: z.string(),
	sexo: contactSexSchema.nullable(),
});

/**
 * `GET /api/contatos/:id/conjuges`: the contact's spouse, or the people who can become one. A
 * contact has at most one spouse; `sem_acesso` means there is one the user cannot see.
 */
export const contactSpouse = z.object({
	conjuge_id: z.uuid().nullable(),
	possui_conjuge: z.boolean(),
	sem_acesso: z.boolean(),
	opcoes: z.array(z.object({ id: z.uuid(), nome: z.string() })),
});

/** Type of the spouse lookup of a contact. */
export type ContactSpouse = z.infer<typeof contactSpouse>;

/** Type of a link between two contacts. */
export type ContactRelation = z.infer<typeof contactRelation>;

/** User that can be granted or denied access to a contact (`GET /api/contatos-acessos`). */
export const contactAccessUser = z.object({
	id: z.uuid(),
	nome: z.string(),
	perfil: z.enum(["administrador", "gerente", "corretor"]),
	atual: z.boolean(),
});

/** Type of a user offered in the contact access picker. */
export type ContactAccessUser = z.infer<typeof contactAccessUser>;

/** Categories of contact documents. */
export const CONTACT_DOCUMENT_KINDS = ["identidade", "residencia", "renda", "outros"] as const;

/** Zod schema for the category of a contact document. */
export const contactDocumentKindSchema = z.enum(CONTACT_DOCUMENT_KINDS);

/** Formats accepted for contact documents. */
export const CONTACT_DOCUMENT_TYPES = [
	"application/pdf",
	"image/jpeg",
	"image/png",
	"image/webp",
] as const;

/** Largest contact document, in bytes (10 MB). */
export const CONTACT_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Most documents one contact can have. */
export const CONTACT_DOCUMENTS_MAX = 50;

/** Formats accepted for a contact photo. */
export const CONTACT_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Largest contact photo, in bytes (2 MB). */
export const CONTACT_PHOTO_MAX_BYTES = 2 * 1024 * 1024;

/** Largest original photo the panel opens to frame; only the framed result is uploaded. */
export const CONTACT_PHOTO_ORIGINAL_MAX_BYTES = 25 * 1024 * 1024;

/** Contact document metadata; the content is only sent by the download endpoint. */
export const contactDocumentRecord = z.object({
	id: z.uuid(),
	nome: z.string(),
	tipo: contactDocumentKindSchema,
	mime: z.enum(CONTACT_DOCUMENT_TYPES),
	criado_em: z.string(),
	tamanho: z.number().int().positive(),
});

/** Type of a contact document's metadata. */
export type ContactDocumentRecord = z.infer<typeof contactDocumentRecord>;

/** Property linked to a contact, with the contact's roles on it. */
export const contactLinkedProperty = propertySnapshot.extend({
	papeis: z.array(propertyContactRoleSchema),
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
	relacoes: z.array(contactRelation),
	gerenciar_acesso: z.boolean(),
	tem_foto: z.boolean(),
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
