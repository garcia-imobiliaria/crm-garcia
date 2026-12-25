import { parsePhoneNumberFromString } from "libphonenumber-js/min";

import {
	CONTACT_DOCUMENT_MAX_BYTES,
	CONTACT_DOCUMENT_TYPES,
	CONTACT_DOCUMENTS_MAX,
	CONTACT_PHOTO_ORIGINAL_MAX_BYTES,
	CONTACT_PHOTO_TYPES,
	errosDeIdentificadores,
} from "@crm/shared";

import paisesTelefone from "./paises-telefone.json";

import type { CONTACT_ADDRESS_FIELDS, CONTACT_BANK_FIELDS } from "@crm/shared";

/** Country of a phone: ISO code, calling code and name in Portuguese. */
export interface PaisTelefone {
	iso: string;
	ddi: string;
	nome: string;
}

/** Countries offered by the phone picker (from libphonenumber-js), Brazil first. */
export const PAISES_TELEFONE: readonly PaisTelefone[] = paisesTelefone;

/**
 * Phone row of the form. `pais` is the ISO code, or `outro` for a calling code typed by hand;
 * then `ddi` is `outro` and `codigo` holds the typed code.
 */
export interface TelefoneForm {
	pais: string;
	ddi: string;
	codigo: string;
	numero: string;
}

/**
 * Splits a stored phone into country, calling code and local number. Numbers without `+` are
 * Brazilian; for codes shared by several countries the number decides the country.
 *
 * @param numero - Stored number, e.g. `+5583977773311`.
 * @param ddiSalvo - Calling code stored with the number, when the user chose one.
 *
 * @returns The phone as the form edits it.
 */
export function separarTelefone(numero = "", ddiSalvo?: string): TelefoneForm {
	const digitos = numero.replaceAll(/\D/g, "");
	const lido = parsePhoneNumberFromString(numero, "BR");
	const internacional = numero.startsWith("+");
	const ddi = ddiSalvo || lido?.countryCallingCode || (internacional ? "" : "55");
	const pais = lido?.country ?? PAISES_TELEFONE.find((pais) => pais.ddi === ddi)?.iso ?? "outro";
	// Some old numbers were stored with the 55 but without the `+`.
	const comDdi =
		internacional ||
		(ddi === "55" && digitos.startsWith("55") && [12, 13].includes(digitos.length));
	return {
		pais,
		ddi: pais === "outro" ? "outro" : ddi,
		codigo: ddi,
		numero: comDdi ? digitos.slice(ddi.length) : digitos,
	};
}

/**
 * Mask of the local number: `(83) 99999-9999` for Brazil, only digits for other countries.
 *
 * @param valor - Typed number.
 * @param ddi - Calling code of the row.
 *
 * @returns The masked number.
 */
export function mascaraTelefone(valor: string, ddi: string): string {
	const digitos = valor.replaceAll(/\D/g, "").slice(0, ddi === "55" ? 11 : 14);
	if (ddi !== "55" || digitos.length <= 2) return digitos;
	const corpo = digitos.slice(2),
		corte = corpo.length > 8 ? 5 : 4;
	return `(${digitos.slice(0, 2)}) ${corpo.slice(0, corte)}${corpo.length > corte ? `-${corpo.slice(corte)}` : ""}`;
}

/**
 * Phones of the form as the API takes them: the calling code and the international number;
 * empty rows are dropped.
 *
 * @param telefones - Rows of the form.
 *
 * @returns The `telefones` field of the request.
 */
export function corpoTelefones(
	telefones: readonly TelefoneForm[],
): { ddi?: string; numero: string }[] {
	return telefones
		.filter((telefone) => telefone.numero.trim())
		.map((telefone) => {
			const ddi = telefone.ddi === "outro" ? telefone.codigo : telefone.ddi;
			return { ...(ddi ? { ddi } : {}), numero: `+${ddi}${telefone.numero.replaceAll(/\D/g, "")}` };
		});
}

/**
 * Formats a field while it is typed: CPF, CNPJ (alphanumeric), mobile, e-mail and random Pix
 * keys. Other fields are returned as typed.
 *
 * @param valor - Typed text.
 * @param tipo - Field or Pix key type.
 *
 * @returns The formatted text.
 */
export function formatarCampo(valor: string, tipo: string): string {
	if (tipo === "cpf")
		return valor
			.replaceAll(/\D/g, "")
			.slice(0, 11)
			.replace(/^(\d{3})(\d)/, "$1.$2")
			.replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2")
			.replace(/(\d{3}\.\d{3}\.\d{3})(\d)/, "$1-$2");
	if (tipo === "cnpj")
		return valor
			.replaceAll(/[^a-z0-9]/gi, "")
			.toUpperCase()
			.slice(0, 14)
			.replace(/^(\w{2})(\w)/, "$1.$2")
			.replace(/^(\w{2}\.\w{3})(\w)/, "$1.$2")
			.replace(/^(\w{2}\.\w{3}\.\w{3})(\w)/, "$1/$2")
			.replace(/(\w{4})(\w{1,2})$/, (todo: string, inicio: string, fim: string, posicao: number) =>
				posicao >= 11 ? `${inicio}-${fim}` : todo,
			);
	if (tipo === "celular") {
		let digitos = valor.replaceAll(/\D/g, "");
		const comDdi = digitos.startsWith("55") && digitos.length > 11;
		if (comDdi) digitos = digitos.slice(2);
		return (comDdi ? "+55 " : "") + mascaraTelefone(digitos, "55");
	}
	if (tipo === "rg")
		return valor
			.toUpperCase()
			.replaceAll(/[^\dX]/g, "")
			.replaceAll(/X(?!$)/g, "")
			.slice(0, 14);
	if (tipo === "cep")
		return valor
			.replaceAll(/\D/g, "")
			.slice(0, 8)
			.replace(/^(\d{5})(\d)/, "$1-$2");
	if (tipo === "uf")
		return valor
			.replaceAll(/[^a-z]/gi, "")
			.slice(0, 2)
			.toUpperCase();
	if (tipo === "palavras") return valor.replaceAll(/\d/g, "");
	if (tipo === "email") return valor.replaceAll(/\s/g, "");
	if (tipo === "aleatoria")
		return valor
			.replaceAll(/[^a-f0-9]/gi, "")
			.slice(0, 32)
			.replace(/^(\w{8})(\w)/, "$1-$2")
			.replace(/^(\w{8}-\w{4})(\w)/, "$1-$2")
			.replace(/^(\w{8}-\w{4}-\w{4})(\w)/, "$1-$2")
			.replace(/^(\w{8}-\w{4}-\w{4}-\w{4})(\w)/, "$1-$2");
	return valor;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Whether a Pix key matches its type.
 *
 * @param tipo - Key type: `cpf`, `cnpj`, `celular`, `email` or `aleatoria`.
 * @param chave - Key as typed.
 *
 * @returns True when the key is plausible for the type.
 */
export function pixValido(tipo: string, chave: string): boolean {
	const digitos = chave.replaceAll(/\D/g, "");
	if (tipo === "cpf") return digitos.length === 11;
	if (tipo === "cnpj") return chave.replaceAll(/[^a-z0-9]/gi, "").length === 14;
	if (tipo === "email") return EMAIL.test(chave);
	if (tipo === "celular") return [10, 11, 12, 13].includes(digitos.length);
	if (tipo === "aleatoria") return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(chave);
	return true;
}

/**
 * Branch with five digits and no separator gets a hyphen before the check digit. Digits are
 * never computed or invented.
 *
 * @param valor - Branch as typed.
 *
 * @returns The branch, adjusted when it has exactly five digits.
 */
export function ajustarAgencia(valor: string): string {
	const bruto = valor.trim();
	return !bruto.includes("-") && /^\d{5}$/.test(bruto) ?
			`${bruto.slice(0, 4)}-${bruto.slice(4)}`
		:	valor;
}

/**
 * Account number with only digits gets a hyphen before the last digit, keeping leading zeros.
 *
 * @param valor - Account as typed.
 *
 * @returns The account, adjusted when it has two or more digits and no separator.
 */
export function ajustarConta(valor: string): string {
	const bruto = valor.trim();
	return !bruto.includes("-") && /^\d{2,}$/.test(bruto) ?
			`${bruto.slice(0, -1)}-${bruto.slice(-1)}`
		:	valor;
}

/**
 * Brazilian phone as the contact file shows it: `+55 (83) 99999-9999`. Numbers of other
 * countries are shown as stored.
 *
 * @param valor - Stored number.
 *
 * @returns The number to show.
 */
export function telefoneExibicao(valor: string | null | undefined): string | null | undefined {
	if (!valor || (valor.startsWith("+") && !valor.startsWith("+55"))) return valor;
	let digitos = valor.replaceAll(/\D/g, "");
	if (digitos.startsWith("55") && [12, 13].includes(digitos.length)) digitos = digitos.slice(2);
	if (![10, 11].includes(digitos.length)) return valor;
	return `+55 (${digitos.slice(0, 2)}) ${digitos.slice(2, -4)}-${digitos.slice(-4)}`;
}

/**
 * CPF or CNPJ as the contact file shows it: `000.000.000-00` or `00.000.000/0000-00`. A value
 * that is not a whole document, punctuated or not, is shown as stored, never cut.
 *
 * @param valor - Stored document.
 * @param tipo - `cpf` or `cnpj`.
 *
 * @returns The document to show.
 */
export function documentoExibicao(
	valor: string | null | undefined,
	tipo: "cpf" | "cnpj",
): string | null | undefined {
	if (!valor) return valor;
	const semPontuacao = valor.replaceAll(/[./\s-]/g, "");
	const completo = tipo === "cpf" ? /^\d{11}$/ : /^[a-z0-9]{14}$/i;
	return completo.test(semPontuacao) ? formatarCampo(semPontuacao, tipo) : valor;
}

/**
 * Why a chosen photo cannot be opened for framing. The framed result, not the original, has to fit
 * the upload limit.
 *
 * @param arquivo - Chosen file.
 *
 * @returns The message, or null when the file can be opened.
 */
export function recusaFoto(arquivo: Pick<File, "size" | "type">): string | null {
	if (!CONTACT_PHOTO_TYPES.some((tipo) => tipo === arquivo.type))
		return "Foto: use JPEG, PNG ou WebP.";
	if (arquivo.size > CONTACT_PHOTO_ORIGINAL_MAX_BYTES)
		return `Foto: escolha um arquivo de até ${megabytes(CONTACT_PHOTO_ORIGINAL_MAX_BYTES)}.`;
	return null;
}

/**
 * Size limit as the messages write it.
 *
 * @param bytes - Whole number of megabytes, in bytes.
 *
 * @returns For example `10 MB`.
 */
function megabytes(bytes: number): string {
	return `${String(bytes / 1024 / 1024)} MB`;
}

/** A chosen document that will not be sent, and why. */
export interface DocumentoRecusado {
	nome: string;
	motivo: string;
}

/**
 * Splits the chosen documents into the ones to attach and the refused ones.
 *
 * @param novos - Files just chosen.
 * @param jaEscolhidos - How many are already waiting to be sent.
 *
 * @returns The accepted files and, for each other one, its name and reason.
 */
export function separarDocumentos<T extends Pick<File, "name" | "size" | "type">>(
	novos: readonly T[],
	jaEscolhidos: number,
): { aceitos: T[]; recusados: DocumentoRecusado[] } {
	const aceitos: T[] = [];
	const recusados: DocumentoRecusado[] = [];
	for (const arquivo of novos) {
		let motivo = "";
		if (!CONTACT_DOCUMENT_TYPES.some((tipo) => tipo === arquivo.type))
			motivo = "formato não aceito (use PDF, JPEG, PNG ou WebP)";
		else if (arquivo.size > CONTACT_DOCUMENT_MAX_BYTES)
			motivo = `maior que ${megabytes(CONTACT_DOCUMENT_MAX_BYTES)}`;
		else if (jaEscolhidos + aceitos.length >= CONTACT_DOCUMENTS_MAX)
			motivo = `passa do limite de ${String(CONTACT_DOCUMENTS_MAX)} arquivos`;
		if (motivo) recusados.push({ nome: arquivo.name, motivo });
		else aceitos.push(arquivo);
	}
	return { aceitos, recusados };
}

/** Fields of the contact form that the client checks before saving. */
export interface DadosValidacao {
	nome?: string | null;
	tipo_pessoa?: "fisica" | "juridica";
	email?: string | null;
	cpf?: string | null;
	cnpj?: string | null;
	rg?: string | null;
	dados_bancarios?: { pix_tipo?: string | null; pix?: string | null };
	endereco?: { cep?: string | null };
}

/** What the contact being edited already has, which stays accepted as it is. */
export interface ContatoGravadoForm {
	cpf?: string | null;
	cnpj?: string | null;
	endereco?: { cep?: string | null };
	telefone?: string | null;
	telefones?: readonly { numero: string }[];
}

/**
 * Type of Pix key in use: the chosen one, or CPF/CNPJ by the person type.
 *
 * @param dados - Form data.
 *
 * @returns The key type.
 */
export function tipoPix(dados: Pick<DadosValidacao, "tipo_pessoa" | "dados_bancarios">): string {
	return dados.dados_bancarios?.pix_tipo || (dados.tipo_pessoa === "juridica" ? "cnpj" : "cpf");
}

/**
 * Checks the contact form before saving, so each wrong field can be marked.
 *
 * @param dados - Form data.
 * @param telefones - Phone rows.
 * @param gravado - The contact being edited; empty for a new one.
 *
 * @returns Message per field (`cep`, `telefone0`, `telefone1`, ... for phones); empty when valid.
 */
export function validarContato(
	dados: DadosValidacao,
	telefones: readonly TelefoneForm[],
	gravado: ContatoGravadoForm = {},
): Record<string, string> {
	const erros = errosDeIdentificadores(
		{
			cpf: dados.cpf,
			cnpj: dados.cnpj,
			cep: dados.endereco?.cep,
			// One entry per row, so the message points at the right one.
			telefones: telefones.map((telefone) => corpoTelefones([telefone])[0]?.numero ?? ""),
		},
		{
			cpf: gravado.cpf,
			cnpj: gravado.cnpj,
			cep: gravado.endereco?.cep,
			telefones: [
				gravado.telefone ?? "",
				...(gravado.telefones ?? []).map((telefone) => telefone.numero),
			],
		},
	);
	if (!dados.nome?.trim() || dados.nome.trim().length < 2) erros.nome = "Informe o nome completo.";
	if (dados.email && !EMAIL.test(dados.email)) erros.email = "Revise o e-mail.";
	const pix = (dados.dados_bancarios?.pix ?? "").trim();
	if (pix && !pixValido(tipoPix(dados), pix))
		erros.pix = "Revise a chave Pix para o tipo selecionado.";
	if (dados.rg && !/^[A-Z0-9]{2,20}$/i.test(dados.rg.replaceAll(/[.\s-]/g, "")))
		erros.rg = "Revise o RG.";
	return erros;
}

/** Contact form state as the request body is built from it. */
export interface FormularioContato extends DadosValidacao {
	nome: string;
	email: string;
	tipo_pessoa: "fisica" | "juridica";
	sexo: string;
	cpf: string;
	cnpj: string;
	rg: string;
	orgao_expedidor: string;
	nacionalidade: string;
	estado_civil: string;
	profissao: string;
	endereco: Partial<Record<(typeof CONTACT_ADDRESS_FIELDS)[number], string | null>>;
	dados_bancarios: Partial<Record<(typeof CONTACT_BANK_FIELDS)[number], string | null>>;
	privado: boolean;
	acesso_usuarios: string[];
	bloqueados: string[];
}

/**
 * Body of `POST /api/contatos` or `PUT /api/contatos/:id` from the form. The compact editor
 * (inside the property form) only knows the main phone, so it sends `telefone` and leaves the
 * stored list of phones alone. Bank data and access lists go only when the user manages them.
 *
 * @param dados - Form state.
 * @param telefones - Phone rows.
 * @param opcoes - Editor mode.
 * @param opcoes.compacto - Compact editor: identity and main phone only.
 * @param opcoes.gerenciar - The user manages access and bank data of this contact.
 *
 * @returns The request body.
 */
export function corpoContato(
	dados: FormularioContato,
	telefones: readonly TelefoneForm[],
	{ compacto, gerenciar }: { compacto: boolean; gerenciar: boolean },
): Record<string, unknown> {
	const base = { nome: dados.nome, email: dados.email || null, tipo_pessoa: dados.tipo_pessoa };
	const lista = corpoTelefones(telefones);
	if (compacto) return { ...base, telefone: lista[0]?.numero ?? null };
	return {
		...base,
		telefones: lista,
		cpf: dados.cpf || null,
		cnpj: dados.cnpj || null,
		rg: dados.rg || null,
		orgao_expedidor: (dados.rg && dados.orgao_expedidor) || null,
		nacionalidade: dados.nacionalidade || null,
		estado_civil: dados.estado_civil || null,
		profissao: dados.profissao || null,
		sexo: dados.sexo || null,
		endereco: dados.endereco,
		...(gerenciar ?
			{
				dados_bancarios: {
					...dados.dados_bancarios,
					tipo: dados.dados_bancarios.tipo || "corrente",
					pix_tipo: tipoPix(dados),
				},
				privado: dados.privado,
				acesso_usuarios: dados.acesso_usuarios,
				// Privado: só os liberados veem, então bloqueios não se aplicam.
				bloqueados: dados.privado ? [] : dados.bloqueados,
			}
		:	{}),
	};
}
