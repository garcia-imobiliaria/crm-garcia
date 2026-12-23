import { registrationPersonRequired } from "@crm/shared";

import type { RegistrationDraftData } from "@crm/shared";

/** Fields of a person in the ficha, in the order of the form. */
export const CAMPOS_PESSOA = [
	["nome", "Nome completo", "text"],
	["cpf", "CPF", "cpf"],
	["rg", "RG ou CNH", "rg"],
	["nacionalidade", "Nacionalidade", "text"],
	["profissao", "Profissão", "palavras"],
	["telefone", "Telefone", "celular"],
	["email", "E-mail", "email"],
	["data_nascimento", "Data de nascimento (opcional)", "date"],
	["filiacao", "Filiação (opcional)", "text"],
] as const;

/** Civil statuses offered in the form. */
export const ESTADOS_CIVIS = [
	"Solteiro(a)",
	"Casado(a)",
	"União estável",
	"Divorciado(a)",
	"Viúvo(a)",
] as const;

/** Documents asked of each person. */
export const DOCUMENTOS_PESSOA = [
	["identidade", "Identidade ou CNH"],
	["residencia", "Comprovante de residência"],
	["renda_ir", "Declaração de imposto de renda (IR; MEI inclui os ganhos do MEI)"],
] as const;

/** Who a document belongs to. */
export type PessoaDocumento = "principal" | "conjuge";

/** Address fields of the ficha, in the order of the form; the CEP comes first and fills the others. */
export const CAMPOS_ENDERECO = [
	["cep", "CEP", "cep"],
	["logradouro", "Rua", "text"],
	["numero", "Número", "text"],
	["complemento", "Complemento (opcional)", "text"],
	["bairro", "Bairro", "text"],
	["cidade", "Cidade", "text"],
	["estado", "Estado (UF)", "uf"],
] as const;

/** Person field names edited as plain text. */
export type CampoPessoa = (typeof CAMPOS_PESSOA)[number][0];

/** Path of a field the form checks, as the API names it. */
export type CaminhoDoCampo = CampoPessoa | `endereco.${(typeof CAMPOS_ENDERECO)[number][0]}`;

/**
 * Text of one person field, empty when absent.
 *
 * @param pessoa - Person of the draft.
 * @param campo - Field name.
 *
 * @returns The value.
 */
export function textoDoCampo(pessoa: RegistrationDraftData, campo: CampoPessoa): string {
	return pessoa[campo] ?? "";
}

/**
 * Text of a field by its path, empty when absent.
 *
 * @param pessoa - Person of the draft.
 * @param caminho - Path of the field.
 *
 * @returns The value.
 */
function valorDoCaminho(pessoa: RegistrationDraftData, caminho: CaminhoDoCampo): string {
	const endereco = CAMPOS_ENDERECO.find(([campo]) => caminho === `endereco.${campo}`);
	if (endereco) return pessoa.endereco?.[endereco[0]] ?? "";
	const campo = CAMPOS_PESSOA.find(([nome]) => nome === caminho);
	return campo ? textoDoCampo(pessoa, campo[0]) : "";
}

/**
 * What is wrong with a filled field, by the rules the API applies when the ficha is sent.
 *
 * @param pessoa - Person of the draft.
 * @param caminho - Path of the field.
 *
 * @returns The message, or empty when the field is fine or not filled yet.
 */
export function erroDoCampo(pessoa: RegistrationDraftData, caminho: CaminhoDoCampo): string {
	const problema = registrationPersonRequired
		.safeParse(pessoa)
		.error?.issues.find((atual) => atual.path.join(".") === caminho);
	if (!problema || !valorDoCaminho(pessoa, caminho).trim()) return "";
	return problema.message;
}

/**
 * Whether the civil status means a spouse (married or stable union).
 *
 * @param estadoCivil - Civil status as typed or picked.
 *
 * @returns True when the ficha asks for the spouse.
 */
export function pedeConjuge(estadoCivil: string | undefined): boolean {
	const normal = semAcento(estadoCivil);
	return normal.includes("casad") || normal.includes("uniao estavel");
}

/**
 * Text in lower case without accents, for comparing civil statuses.
 *
 * @param texto - Text as typed.
 *
 * @returns The comparable text.
 */
function semAcento(texto: string | undefined): string {
	return (texto ?? "")
		.normalize("NFD")
		.replaceAll(/[\u0300-\u036f]/g, "")
		.toLowerCase();
}

/**
 * Whether the civil status is married, which asks for the marriage certificate.
 *
 * @param estadoCivil - Civil status.
 *
 * @returns True when married.
 */
export function ehCasado(estadoCivil: string | undefined): boolean {
	return semAcento(estadoCivil).includes("casad");
}
