import * as z from "zod";

import { contactBankData } from "./contacts";
import { successEnvelope } from "./envelope";

// Contratos de locação e venda (`/api/contratos`). Named "agreements" here because "contract"
// already means the API contracts of this package.

/** Default signing city: the agency is in João Pessoa, so its agreements are signed there. */
export const AGREEMENT_SIGNING_CITY = "João Pessoa";

/** Kinds of agreement: sale, long-term rental and vacation rental. */
export const AGREEMENT_KINDS = ["venda", "locacao", "temporada"] as const;

/** Zod schema for the kind of an agreement. */
export const agreementKindSchema = z.enum(AGREEMENT_KINDS);

/** Kind of an agreement. */
export type AgreementKind = z.infer<typeof agreementKindSchema>;

/** Guarantees of a generated rental agreement; each has its own clause and Word model. */
export const LEASE_GUARANTEES = ["fiador", "seguro", "caucao"] as const;

/** Zod schema for the guarantee of a rental agreement. */
export const leaseGuaranteeSchema = z.enum(LEASE_GUARANTEES);

/** Ways the rent is paid. */
export const LEASE_PAYMENTS = ["dinheiro", "pix", "cheque", "boleto", "transferencia"] as const;

/** Methods for transferring the owners' proceeds, independently from rent collection. */
export const ADMINISTRATION_PAYMENTS = [
	"transferencia",
	"pix",
	"dinheiro",
	"cheque",
	"boleto",
] as const;

/** Rent adjustment indexes. */
export const LEASE_INDEXES = ["Todos", "IGP-M", "IPCA", "INPC", "IGP-DI"] as const;

/** Index of a saved agreement: "Sem reajuste" is no longer offered, but older versions keep it. */
const savedLeaseIndex = z.enum([...LEASE_INDEXES, "Sem reajuste"]);

/** Formats accepted for an attached agreement document. */
export const AGREEMENT_DOCUMENT_TYPES = [
	"application/pdf",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

/** Largest attached agreement document, in bytes (10 MB). */
export const AGREEMENT_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Most documents attached to one agreement. */
export const AGREEMENT_DOCUMENTS_MAX = 20;

/** Most people in one role of an agreement. */
export const AGREEMENT_PARTIES_MAX = 10;

/** Grammatical gender used to agree role names ("locador"/"locadora"); never inferred from the name. */
export const agreementTreatmentSchema = z.enum(["masculino", "feminino", ""]);

const partyFields = {
	contato_id: z.uuid().nullable(),
	nome: z.string(),
	tipo_pessoa: z.enum(["fisica", "juridica"]),
	tratamento: agreementTreatmentSchema,
	cpf: z.string(),
	rg: z.string(),
	orgao_expedidor: z.string(),
	cnpj: z.string(),
	representante: z.string(),
	nacionalidade: z.string(),
	estado_civil: z.string(),
	profissao: z.string(),
	telefone: z.string(),
	email: z.string(),
	endereco: z.string(),
};

/** Spouse of a party: signs beside them, never takes a role of its own. */
export const agreementSpouse = z.object(partyFields);

/** Type of the spouse of a party. */
export type AgreementSpouse = z.infer<typeof agreementSpouse>;

/** How messages name the fields a person of a generated agreement may lack. */
export const AGREEMENT_PERSON_LABELS = {
	nome: "nome",
	tratamento: "tratamento",
	cpf: "CPF",
	cnpj: "CNPJ",
	representante: "representante",
	nacionalidade: "nacionalidade",
	estado_civil: "estado civil",
	profissao: "profissão",
	endereco: "endereço",
} as const satisfies Partial<Record<keyof AgreementSpouse, string>>;

/** Person in a role of a generated agreement, as saved in the version. */
export const agreementParty = z.object({ ...partyFields, conjuge: agreementSpouse.nullable() });

/** Type of a person in a generated agreement. */
export type AgreementParty = z.infer<typeof agreementParty>;

/** Witness of a generated rental agreement. */
export const agreementWitness = z.object({ nome: z.string(), cpf: z.string() });

/** Immutable administration data captured with the rental agreement version. */
export const administrationData = z.object({
	locadores: z.array(
		z.object({
			pessoa: agreementParty,
			banco: contactBankData,
			percentual: z.string().nullable().optional(),
		}),
	),
	repasse_metodo: z.enum(ADMINISTRATION_PAYMENTS).optional(),
	endereco_imovel: z.string(),
	aluguel: z.string(),
	uso: z.string(),
	assinatura: z.string(),
	cidade_assinatura: z.string(),
	testemunhas: z.array(agreementWitness),
});

/** Snapshot of an administration agreement. */
export type AdministrationData = z.infer<typeof administrationData>;

/** Operational metadata imported from the source system; never supplied by contract editors. */
export const agreementManagement = z.object({
	origem: z.string().optional(),
	codigo_origem: z.string().optional(),
	uso: z.string().optional(),
	vencimento: z.string().optional(),
	dia_pagamento: z.number().int().min(1).max(31).optional(),
	administracao_percentual: z.string().optional(),
	administracao_valor: z.string().optional(),
	garantia: z.string().optional(),
	indeterminado: z.boolean().optional(),
	status: z.string().optional(),
	encerramento: z.string().optional(),
	seguros: z
		.array(
			z.object({
				tipo: z.string(),
				inicio: z.string().optional(),
				fim: z.string().optional(),
				apolice: z.string().optional(),
				valor: z.string().optional(),
				mensal: z.string().optional(),
			}),
		)
		.optional(),
});

/** Editable sale finances, independent from immutable imported metadata. */
export const agreementFinance = z.object({
	comissao_percentual: z.string(),
	comissao_valor: z.string(),
	pagamento: z.string(),
	finalizacao: z.string(),
});
const administrationFields = {
	administracao_valor: z.string().nullable().optional(),
	financeiro: agreementFinance.optional(),
	dia_pagamento: z.number().int().min(1).max(31).optional(),
	gestao: agreementManagement.optional(),
	com_administracao: z.boolean().optional(),
	repasse_metodo: z.enum(ADMINISTRATION_PAYMENTS).optional(),
	administracao: administrationData.nullable().optional(),
};

/** Default conditions copied from the settings into each rental version. */
export const leaseDefaults = z.object({
	multa_atraso: z.string(),
	juros_mensal: z.string(),
	multa_rescisao: z.string(),
});

/** Rental agreement generated from the original Word models (fiador, seguro-fiança, caução). */
export const leaseData = z.object({
	...administrationFields,
	modalidade: z.literal("locacao"),
	externo: z.literal(false),
	imovel_id: z.uuid(),
	titulo: z.string(),
	garantia: leaseGuaranteeSchema,
	locadores: z.array(agreementParty),
	locatarios: z.array(agreementParty),
	fiadores: z.array(agreementParty),
	testemunhas: z.array(agreementWitness),
	endereco_imovel: z.string(),
	descricao_imovel: z.string(),
	uso: z.string(),
	encargos: z.string(),
	pagamento: z.enum(LEASE_PAYMENTS),
	indice_reajuste: savedLeaseIndex,
	garantia_descricao: z.string(),
	garantia_valor: z.string(),
	clausula_garantia: z.string(),
	clausulas: z.string(),
	cidade_assinatura: z.string(),
	inicio: z.string(),
	fim: z.string(),
	assinatura: z.string(),
	vencimento: z.string(),
	dia_pagamento: z.number().int().min(1).max(31).optional(),
	aluguel: z.string(),
	condominio: z.string(),
	condominio_incluso: z.boolean(),
	agua_inclusa: z.boolean(),
	gas_incluso: z.boolean(),
	padroes: leaseDefaults,
	configuracao_versao: z.number().int().nullable(),
});

/** Type of a generated rental agreement. */
export type LeaseData = z.infer<typeof leaseData>;

/** Fields of a heirs' sale (Word model "herdeiros"), all required. */
export const SALE_FIELDS = [
	"falecidos",
	"descricao_imovel",
	"sinal",
	"comissao",
	"comissao_vendedores",
	"distribuicao_sinal",
	"contas",
	"saldo",
	"distribuicao_saldo",
	"prazo_posse",
] as const;

/** Sale of a property by heirs, generated from the Word model. Sellers are `locadores`. */
export const saleData = z.object({
	...administrationFields,
	modalidade: z.literal("venda"),
	externo: z.literal(false),
	imovel_id: z.uuid(),
	titulo: z.string(),
	locadores: z.array(agreementParty),
	locatarios: z.array(agreementParty),
	aluguel: z.string(),
	inicio: z.string(),
	assinatura: z.string(),
	cidade_assinatura: z.string(),
	venda: z.record(z.enum(SALE_FIELDS), z.string()),
});

/** Type of a generated sale agreement. */
export type SaleData = z.infer<typeof saleData>;

/** Party of an external agreement: only the contact and its name. */
export const externalParty = z.object({
	contato_id: z.uuid(),
	nome: z.string(),
	tipo_pessoa: z.enum(["fisica", "juridica"]),
});

/** Agreement made outside the CRM: metadata for the lists, the file is attached. */
const externalBasicData = z.object({
	...administrationFields,
	modalidade: agreementKindSchema,
	externo: z.literal(true),
	imovel_id: z.uuid(),
	titulo: z.string(),
	locadores: z.array(externalParty),
	locatarios: z.array(externalParty),
	aluguel: z.string(),
	inicio: z.string(),
	fim: z.string(),
});

/** Rentals edited in the same form, while their signed document remains external. */
export const externalLeaseData = leaseData.extend({ externo: z.literal(true) });
export const externalData = z.union([externalLeaseData, externalBasicData]);

/** Type of an external agreement. */
export type ExternalData = z.infer<typeof externalData>;

/** Data of one agreement version. */
export const agreementData = z.union([leaseData, saleData, externalData]);

/** Type of the data of one agreement version. */
export type AgreementData = z.infer<typeof agreementData>;

/** Independent current documents, each with its own attachment history. */
export const AGREEMENT_DOCUMENT_CATEGORIES = [
	"contrato",
	"administracao",
	"vistoria_entrada",
	"vistoria_saida",
] as const;
export const agreementDocumentCategory = z.enum(AGREEMENT_DOCUMENT_CATEGORIES);

/** Category of an independent attached document. */
export type AgreementDocumentCategory = z.infer<typeof agreementDocumentCategory>;

/** Attached document (metadata); the content only comes from the download endpoint. */
export const agreementDocument = z.object({
	categoria: agreementDocumentCategory,
	id: z.uuid(),
	nome: z.string(),
	mime: z.enum(AGREEMENT_DOCUMENT_TYPES),
	versao: z.number().int().positive(),
	criado_em: z.string(),
});

/** Type of an attached agreement document. */
export type AgreementDocument = z.infer<typeof agreementDocument>;

/** Agreement row with the data of its current version. */
export const agreementRecord = z.object({
	id: z.uuid(),
	criado_por: z.uuid(),
	imovel_id: z.uuid(),
	titulo: z.string(),
	dados: agreementData,
	versao: z.number().int().positive(),
	criado_em: z.string(),
	atualizado_em: z.string(),
});

/** What still blocks generating the Word and PDF of a version (empty when ready). */
const pendencias = z.array(z.string());

/**
 * `POST /api/contratos` (201) and `PUT /api/contratos/:id`: the saved version. A repeated `POST`
 * with the same `id` answers 200 with `repetido` and the agreement as it is saved. Saving what is
 * already saved writes no new version.
 */
export const agreementWriteResponse = successEnvelope(
	agreementRecord.extend({ pendencias }),
).extend({ repetido: z.literal(true).optional() });

/** `GET /api/contratos/:id`: the agreement, its documents and version history. */
export const agreementDetail = agreementRecord.extend({
	pendencias,
	documentos: z.array(agreementDocument),
	versoes: z.array(
		z.object({
			versao: z.number().int().positive(),
			criado_em: z.string(),
			externo: z.boolean(),
		}),
	),
	pode_baixar: z.boolean(),
});

/** Type of an agreement as the editor receives it. */
export type AgreementDetail = z.infer<typeof agreementDetail>;

/** `GET /api/contratos/:id`. */
export const agreementDetailResponse = successEnvelope(agreementDetail);

/** Row of the agreement list of one kind. `documento` is the current contract document, if any. */
export const agreementListItem = z.object({
	proprio: z.boolean().optional(),
	gestao: agreementManagement.optional(),
	imovel: z
		.object({
			id: z.uuid(),
			endereco: z.string(),
			foto: z.string().nullable(),
			uso: z.string().nullable(),
		})
		.optional(),
	com_administracao: z.boolean().optional(),
	repasse_metodo: z.enum(ADMINISTRATION_PAYMENTS).optional(),
	id: z.uuid(),
	titulo: z.string(),
	versao: z.number().int().positive(),
	atualizado_em: z.string(),
	modalidade: agreementKindSchema,
	locadores: z.array(z.string()),
	locatarios: z.array(z.string()),
	valor: z.string(),
	inicio: z.string(),
	fim: z.string(),
	externo: z.boolean(),
	documento: agreementDocument.nullable(),
});

/** Type of a row of the agreement list. */
export type AgreementListItem = z.infer<typeof agreementListItem>;

/** `GET /api/contratos?modalidade=`. */
export const agreementListResponse = successEnvelope(z.array(agreementListItem));

/** `POST /api/contratos/:id/documentos` (201): the attached document. */
export const agreementDocumentResponse = successEnvelope(
	agreementDocument.pick({ id: true, nome: true, versao: true }),
);

/** Default conditions and guarantee clauses for new rental agreements. */
export const agreementSettingsData = z.object({
	indice_reajuste: savedLeaseIndex,
	prazo_meses: z.number().int().min(1).max(120),
	multa_atraso: z.string(),
	juros_mensal: z.string(),
	multa_rescisao: z.string(),
	clausula_fiador: z.string(),
	clausula_seguro: z.string(),
	clausula_caucao: z.string(),
});

/** Type of the agreement settings. */
export type AgreementSettingsData = z.infer<typeof agreementSettingsData>;

/** `GET` and `PUT /api/contratos/configuracao`: the settings and their version. */
export const agreementSettingsResponse = successEnvelope(
	z.object({
		dados: agreementSettingsData,
		versao: z.number().int().positive(),
		atualizado_em: z.string(),
	}),
);

/** Type of the agreement settings with their version. */
export type AgreementSettings = z.infer<typeof agreementSettingsResponse>["dados"];
