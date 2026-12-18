import type { RegistrationDraftData, RegistrationSubmissionRecord } from "@crm/shared";

/** A contact that matched an envio, as the queue lists it. */
export type ContatoCoincidente = NonNullable<RegistrationSubmissionRecord["duplicados"]>[number];

/** One field where the ficha and the chosen contact disagree. */
export interface Conflito {
	/** Field path as the API names it, `endereco.bairro` or `conjuge.profissao`. */
	campo: string;
	daFicha: string;
	doContato: string;
}

/**
 * Text of a field by its path in a person's data or in a contact.
 *
 * @param origem - Draft or contact record.
 * @param caminho - `nome` or `endereco.bairro`.
 *
 * @returns The text, empty when absent.
 */
export function valorDoCampo(origem: Record<string, unknown>, caminho: string): string {
	const ponto = caminho.indexOf(".");
	if (ponto === -1) {
		const valor = origem[caminho];
		return typeof valor === "string" ? valor : "";
	}
	const interno = origem[caminho.slice(0, ponto)];
	if (typeof interno !== "object" || interno === null) return "";
	const subcampo = Object.entries({ ...interno }).find(
		([chave]) => chave === caminho.slice(ponto + 1),
	);
	return typeof subcampo?.[1] === "string" ? subcampo[1] : "";
}

/**
 * Fields the API reported as in conflict, with both values side by side.
 *
 * @param campos - Field messages of the 409 answer.
 * @param ficha - Data of the person in the ficha.
 * @param contato - Contact that receives the data.
 * @param prefixo - `conjuge.` for the spouse, empty otherwise.
 *
 * @returns One entry per conflicting field of this person.
 */
export function conflitosDaPessoa(
	campos: Record<string, string>,
	ficha: RegistrationDraftData,
	contato: ContatoCoincidente | undefined,
	prefixo: string,
): Conflito[] {
	if (!contato) return [];
	return Object.keys(campos)
		.filter((campo) => campo.startsWith(prefixo))
		.map((campo) => campo.slice(prefixo.length))
		.map((campo) => ({
			campo,
			daFicha: valorDoCampo({ ...ficha }, campo),
			doContato: valorDoCampo({ ...contato }, campo),
		}));
}

/**
 * The choices as the review body takes them: one value per conflicting field.
 *
 * @param escolhas - Chosen value by field path.
 *
 * @returns Partial data with only the chosen fields.
 */
export function corpoDeEscolhas(escolhas: Record<string, string>): RegistrationDraftData {
	const endereco: Record<string, string> = {};
	const dados: RegistrationDraftData = {};
	for (const [campo, valor] of Object.entries(escolhas)) {
		if (campo.startsWith("endereco.")) endereco[campo.slice("endereco.".length)] = valor;
		else Object.assign(dados, { [campo]: valor });
	}
	return Object.keys(endereco).length ? { ...dados, endereco } : dados;
}
