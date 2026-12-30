import * as z from "zod";

import { cnpjValido, cpfValido, telefoneValido } from "../identificadores";

import { CONTACT_ADDRESS_FIELDS, CONTACT_SEXES } from "./contacts";
import { successEnvelope } from "./envelope";

/** Who a ficha cadastral is about: the tenant or the guarantor of a rental. */
export const REGISTRATION_ROLES = ["locatario", "fiador"] as const;

/** Guarantee modalities of a rental; the modality of the link decides which guarantee ficha is asked. */
export const REGISTRATION_GUARANTEES = ["fiador", "fianca_aluguel", "caucao"] as const;

/** Kinds of document the person attaches to a ficha. */
export const REGISTRATION_DOCUMENT_TYPES = [
	"identidade",
	"residencia",
	"renda_ir",
	"certidao_casamento",
] as const;

/** Whose document it is: the person who fills the ficha or the spouse. */
export const REGISTRATION_DOCUMENT_PERSONS = ["principal", "conjuge"] as const;

/** Formats accepted for the documents of a ficha. */
export const REGISTRATION_DOCUMENT_FORMATS = [
	"application/pdf",
	"image/jpeg",
	"image/png",
	"image/webp",
] as const;

/** Largest document of a ficha, in bytes (10 MB). */
export const REGISTRATION_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Days a link de ficha stays valid. */
export const REGISTRATION_LINK_DAYS = 7;

/** Required address fields of a person in a ficha. */
export const REGISTRATION_REQUIRED_ADDRESS_FIELDS = [
	"cep",
	"logradouro",
	"numero",
	"bairro",
	"cidade",
	"estado",
] as const;

const text = z.string().trim().max(200);
const address = z.partialRecord(z.enum(CONTACT_ADDRESS_FIELDS), z.string().trim().max(180));

/** Data of one person (the tenant, the guarantor or a spouse) as saved in a draft: every field is optional. */
const registrationPersonDraft = z
	.object({
		nome: text,
		cpf: text,
		cnpj: text,
		rg: text,
		sexo: z.enum(CONTACT_SEXES),
		nacionalidade: text,
		estado_civil: text,
		profissao: text,
		telefone: text,
		email: text,
		data_nascimento: text,
		filiacao: text,
		endereco: address,
	})
	.partial()
	.strict();

/** Draft of a ficha: the person and, when married or in a união estável, the spouse. */
export const registrationDraftData = registrationPersonDraft.extend({
	conjuge: registrationPersonDraft.optional(),
});

/** Validated draft data of a ficha. */
export type RegistrationDraftData = z.infer<typeof registrationDraftData>;

/** Body of `PUT /publico/cadastros/:token`: the draft the person saved. */
export const registrationDraftInput = z.object({ dados: registrationDraftData }).strict();

const requiredText = z.string().trim().min(1, "Preenchimento obrigatório.").max(200);

/** RG or CNH in a ficha: 5 to 14 digits; the check digit of some states' RG is an X. */
const RG_FORMAT = /^\d{4,13}[\dX]$/i;

/** Two-letter codes of the Brazilian states. */
const STATES = new Set(
	"AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "),
);

/** Required text of a field that is only words, such as the occupation. */
const requiredWords = requiredText.regex(/^\D*$/, "Este campo não aceita números.");

/**
 * What a person must have filled when the ficha is submitted (documents are checked apart). CPF,
 * CNPJ and phone follow the rules of the contact they will be saved in.
 */
export const registrationPersonRequired = z
	.object({
		nome: requiredText,
		cpf: z
			.string()
			.trim()
			.max(200)
			.refine((value) => !value || cpfValido(value), "CPF inválido. Confira os números.")
			.optional(),
		cnpj: z
			.string()
			.trim()
			.max(200)
			.refine((value) => !value || cnpjValido(value), "CNPJ inválido. Confira os caracteres.")
			.optional(),
		rg: requiredText.refine(
			(value) => RG_FORMAT.test(value.replaceAll(/[.\s-]/g, "")),
			"Informe um RG ou CNH só com números (de 5 a 14 dígitos).",
		),
		sexo: z.enum(CONTACT_SEXES, "Preenchimento obrigatório."),
		nacionalidade: requiredWords,
		estado_civil: requiredText,
		profissao: requiredWords,
		telefone: requiredText.refine(telefoneValido, "Telefone inválido. Confira o DDD e o número."),
		email: z.email("Informe um e-mail válido.").max(150),
		endereco: z.object({
			cep: requiredText.refine(
				(value) => /^\d{8}$/.test(value.replaceAll(/[.\s-]/g, "")),
				"Informe um CEP com 8 dígitos.",
			),
			logradouro: requiredText,
			numero: requiredText,
			bairro: requiredText,
			cidade: requiredText,
			estado: requiredText.refine(
				(value) => STATES.has(value.toUpperCase()),
				"Informe a sigla do estado, como PB.",
			),
		}),
	})
	.refine(
		(person) =>
			(person.cpf ?? "").replaceAll(/\D/g, "") !== "" || (person.cnpj ?? "").trim() !== "",
		{
			error: "Informe o CPF ou o CNPJ.",
			path: ["cpf"],
		},
	);

/** Link de ficha as staff sees it in the list. */
export const registrationLinkRecord = z.object({
	id: z.uuid(),
	papel: z.enum(REGISTRATION_ROLES),
	modalidade: z.enum(REGISTRATION_GUARANTEES).nullable(),

	/** Existing contact the ficha completes. */
	contato_id: z.uuid().nullable(),
	contato_nome: z.string().nullable(),
	locatario_nome: z.string().nullable(),
	locatario_contato_id: z.uuid().nullable(),
	locatario_envio_id: z.uuid().nullable(),
	expira_em: z.iso.datetime(),
	revogado_em: z.iso.datetime().nullable(),
	criado_em: z.iso.datetime(),
	criado_por: z.uuid(),
	envio_id: z.uuid().nullable(),
	envio_status: z.enum(["rascunho", "pendente", "aprovado", "rejeitado"]).nullable(),

	/** Address to copy again; only while the link can still be filled in, and null when it cannot be read. */
	url: z.string().nullable(),
});

/** A link de ficha as the list shows it. */
export type RegistrationLinkRecord = z.infer<typeof registrationLinkRecord>;

/** Body of `POST /api/cadastro/links`: a tenant link with its guarantee, or a guarantor link tied to its tenant. */
export const registrationLinkInput = z.discriminatedUnion("papel", [
	z
		.object({
			papel: z.literal("locatario"),
			modalidade: z.enum(REGISTRATION_GUARANTEES),
			contato_id: z.uuid().optional(),
		})
		.strict(),
	z
		.object({
			papel: z.literal("fiador"),
			locatario_contato_id: z.uuid().optional(),
			locatario_envio_id: z.uuid().optional(),
		})
		.strict()
		.refine(
			(input) =>
				(input.locatario_contato_id === undefined) !== (input.locatario_envio_id === undefined),
			{
				error: "Informe o contato ou o envio do locatário.",
				path: ["locatario_contato_id"],
			},
		),
]);

/** Query of `GET /api/cadastro/links`: only the links of a contact (its ficha, or its guarantor's). */
export const registrationLinkQuery = z.object({ contato_id: z.uuid().optional() });

/** Validated body of a link de ficha. */
export type RegistrationLinkInput = z.infer<typeof registrationLinkInput>;

/** `POST /api/cadastro/links`: the link and its address. */
export const registrationLinkCreatedResponse = successEnvelope(
	registrationLinkRecord.extend({ url: z.string() }),
);

/** `GET /api/cadastro/links`. */
export const registrationLinkListResponse = successEnvelope(z.array(registrationLinkRecord));

/** What the public form shows and restores: the role, the guarantee, the names it is about and the saved draft. */
export const registrationPublicResponse = successEnvelope(
	z.object({
		papel: z.enum(REGISTRATION_ROLES),
		modalidade: z.enum(REGISTRATION_GUARANTEES).nullable(),

		/** Name of the contact the ficha is for; nothing else about it reaches the client. */
		contato_nome: z.string().nullable(),
		locatario_nome: z.string().nullable(),
		expira_em: z.iso.datetime(),
		enviado: z.boolean(),
		dados: registrationDraftData,
		documentos: z.array(
			z.object({
				pessoa: z.enum(REGISTRATION_DOCUMENT_PERSONS),
				tipo: z.enum(REGISTRATION_DOCUMENT_TYPES),
				nome: z.string(),
			}),
		),
	}),
);

/** Body of `POST /publico/cadastros/:token/enviar`: the version of the terms the client accepted. */
export const registrationSubmitInput = z.strictObject({ termo_versao: z.string().max(20) });

/** Validated data of the public form. */
export type RegistrationPublicData = z.infer<typeof registrationPublicResponse>["dados"];

/** `PUT /publico/cadastros/:token` and `POST .../enviar`: where the envio stands. */
export const registrationSubmissionResponse = successEnvelope(
	z.object({ id: z.uuid(), status: z.enum(["rascunho", "pendente"]) }),
);

/** `POST /publico/cadastros/:token/documentos/:pessoa/:tipo`. */
export const registrationDocumentResponse = successEnvelope(
	z.object({
		id: z.uuid(),
		pessoa: z.enum(REGISTRATION_DOCUMENT_PERSONS),
		tipo: z.enum(REGISTRATION_DOCUMENT_TYPES),
		nome: z.string(),
	}),
);

/** Body of `POST /api/cadastro/envios/:id/revisao`: approve (with the choices of the merge) or reject. */
export const registrationReviewInput = z
	.object({
		acao: z.enum(["aprovar", "rejeitar"]),
		contato_id: z.uuid().optional(),
		conjuge_contato_id: z.uuid().optional(),
		dados_principal: registrationDraftData.optional(),
		dados_conjuge: registrationDraftData.optional(),
	})
	.strict();

/** `POST /api/cadastro/envios/:id/revisao`. */
export const registrationReviewResponse = successEnvelope(
	z.object({
		id: z.uuid(),
		status: z.enum(["aprovado", "rejeitado"]),
		contato_id: z.uuid().optional(),
	}),
);

/** An existing contact that shares the CPF or CNPJ (a duplicate) or the phone or e-mail (similar) with an envio. */
export const registrationMatchedContact = z.object({
	id: z.uuid(),
	nome: z.string(),
	cpf: z.string().nullable(),
	cnpj: z.string().nullable(),
	rg: z.string().nullable(),
	sexo: z.string().nullable(),
	nacionalidade: z.string().nullable(),
	estado_civil: z.string().nullable(),
	profissao: z.string().nullable(),
	telefone: z.string().nullable(),
	email: z.string().nullable(),
	endereco: z.record(z.string(), z.unknown()),
});

/** One envio in the review queue. Matches are sent to management only. */
export const registrationSubmissionRecord = z.object({
	id: z.uuid(),
	papel: z.enum(REGISTRATION_ROLES),
	modalidade: z.enum(REGISTRATION_GUARANTEES).nullable(),
	locatario_nome: z.string().nullable(),
	dados: registrationDraftData,
	status: z.enum(["pendente", "aprovado", "rejeitado"]),
	enviado_em: z.iso.datetime(),

	/** Version of the terms accepted when it was sent; null for the ones sent before the terms. */
	termo_versao: z.string().nullable(),
	criado_por: z.uuid(),
	contato_id: z.uuid().nullable(),

	/** Name of the contact the link was created from; only management approves these. */
	link_contato_nome: z.string().nullable(),

	/** That contact, sent to management only. */
	link_contato: registrationMatchedContact.nullable().optional(),
	documentos: z.array(
		z.object({
			id: z.uuid(),
			pessoa: z.enum(REGISTRATION_DOCUMENT_PERSONS),
			tipo: z.enum(REGISTRATION_DOCUMENT_TYPES),
			nome: z.string(),
			mime: z.string(),
		}),
	),
	duplicados: z.array(registrationMatchedContact).optional(),
	duplicados_conjuge: z.array(registrationMatchedContact).optional(),
	semelhantes: z.array(registrationMatchedContact).optional(),
	semelhantes_conjuge: z.array(registrationMatchedContact).optional(),
});

/** One envio of the review queue. */
export type RegistrationSubmissionRecord = z.infer<typeof registrationSubmissionRecord>;

/** `GET /api/cadastro/envios`. */
export const registrationSubmissionListResponse = successEnvelope(
	z.array(registrationSubmissionRecord),
);
