// Textos livres da cópia local: cobre documentos, telefones, e-mails e nomes completos conhecidos,
// e acha os identificadores escritos num texto. A anonimização e a verificação usam as mesmas
// regras, para a verificação procurar exatamente o que a anonimização cobre.
import { isValidCpf } from "@crm/testing";

const CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const CNPJ = /(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/g;
const TELEFONE = /(?<!\d)(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-.\s]?\d{4}(?!\d)/g;

/** Telefone sem DDD: celular, ou fixo da região (começa com 3) com hífen, para não cobrir "2023-2024". */
const TELEFONE_SEM_DDD = /(?<!\d)(?:9\d{4}[-.\s]?\d{4}|3\d{3}-\d{4})(?!\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** Ids, códigos, links e hashes são mantidos de propósito, e seus dígitos não são telefones. */
export const CHAVE_MANTIDA = /(?:^|_)(?:id|code|codigo|url|link|hash|slug)$|^link_anuncio_externo$/;

/** Letras que aparecem com acento em nomes em português. */
const VARIANTES: Readonly<Record<string, string>> = {
	a: "aàáâãä",
	e: "eèéêë",
	i: "iìíîï",
	o: "oòóôõö",
	u: "uùúûü",
	c: "cç",
	n: "nñ",
};

/**
 * Nome em forma comparável: minúsculas, sem acentos e com um espaço entre as palavras.
 *
 * @param nome - Nome como foi escrito.
 *
 * @returns O nome normalizado.
 */
export function normalizarNome(nome: string): string {
	return nome
		.normalize("NFD")
		.replaceAll(/\p{M}/gu, "")
		.toLowerCase()
		.trim()
		.replaceAll(/\s+/g, " ");
}

/**
 * Se o nome tem mais de uma palavra; nomes de uma palavra só cobririam demais ("Maria", "Santana").
 *
 * @param nome - Nome normalizado.
 *
 * @returns Verdadeiro para nomes completos.
 */
export function ehNomeCompleto(nome: string): boolean {
	return nome.includes(" ");
}

const padroes = new WeakMap<readonly string[], RegExp | null>();

/**
 * Uma expressão que acha qualquer um dos nomes, sem diferenciar maiúsculas e acentos, só como
 * palavras inteiras. Os mais longos vêm antes, para "Maria dos Reis Lima" ganhar de "Maria dos Reis".
 *
 * @param nomes - Nomes completos normalizados.
 *
 * @returns A expressão, ou nulo sem nomes.
 */
function padraoDosNomes(nomes: readonly string[]): RegExp | null {
	const guardado = padroes.get(nomes);
	if (guardado !== undefined) return guardado;
	const alternativas = [...new Set(nomes)]
		.toSorted((primeiro, segundo) => segundo.length - primeiro.length)
		.map((nome) =>
			nome.replaceAll(/./gsu, (letra) => {
				if (letra === " ") return String.raw`\s+`;
				const variantes = VARIANTES[letra];
				return variantes ? `[${variantes}]` : RegExp.escape(letra);
			}),
		);
	const padrao =
		alternativas.length ?
			new RegExp(`(?<!\\p{L})(?:${alternativas.join("|")})(?!\\p{L})`, "giu")
		:	null;
	padroes.set(nomes, padrao);
	return padrao;
}

/**
 * Cobre num texto os nomes completos conhecidos, documentos, telefones e e-mails.
 *
 * @param texto - Texto livre.
 * @param nomes - Nomes completos normalizados (`normalizarNome`).
 *
 * @returns O texto coberto.
 */
export function cobrir(texto: string, nomes: readonly string[]): string {
	const semIdentificadores = texto
		.replaceAll(EMAIL, "[e-mail]")
		.replaceAll(CNPJ, "[documento]")
		.replaceAll(CPF, (trecho) =>
			trecho.includes(".") || isValidCpf(trecho.replaceAll(/\D/g, "")) ? "[documento]" : trecho,
		)
		.replaceAll(TELEFONE, "[fone]")
		.replaceAll(TELEFONE_SEM_DDD, "[fone]");
	const padrao = padraoDosNomes(nomes);
	return padrao ? semIdentificadores.replaceAll(padrao, "[nome]") : semIdentificadores;
}

/**
 * Nomes completos citados num texto.
 *
 * @param texto - Texto livre.
 * @param nomes - Nomes completos normalizados.
 *
 * @returns Os nomes encontrados, normalizados.
 */
export function nomesCitados(texto: string, nomes: readonly string[]): string[] {
	const padrao = padraoDosNomes(nomes);
	return padrao ? [...texto.matchAll(padrao)].map(([trecho]) => normalizarNome(trecho)) : [];
}

/**
 * Cobre cada texto de um JSON, menos os de chaves mantidas (ids, códigos, links).
 *
 * @param valor - Qualquer valor JSON.
 * @param nomes - Nomes completos normalizados.
 * @param chave - Chave em que o valor está.
 *
 * @returns O mesmo valor, com os textos cobertos.
 */
export function cobrirJson(valor: unknown, nomes: readonly string[], chave = ""): unknown {
	if (CHAVE_MANTIDA.test(chave)) return valor;
	if (typeof valor === "string") return cobrir(valor, nomes);
	if (Array.isArray(valor)) return valor.map((item) => cobrirJson(item, nomes, chave));
	if (typeof valor === "object" && valor !== null)
		return Object.fromEntries(
			Object.entries(valor).map(([nome, item]) => [nome, cobrirJson(item, nomes, nome)]),
		);
	return valor;
}

/**
 * Identificadores pessoais escritos num texto, em forma comparável.
 *
 * @param texto - Texto livre ou valor de um campo.
 *
 * @returns CPFs válidos, CNPJs e telefones só com dígitos, e e-mails em minúsculas.
 */
function identificadoresDoTexto(texto: string): string[] {
	const digitos = (padrao: RegExp) =>
		(texto.match(padrao) ?? []).map((trecho) => trecho.replaceAll(/\D/g, ""));
	return [
		...digitos(CPF).filter((numero) => isValidCpf(numero)),
		...digitos(CNPJ),
		...digitos(TELEFONE).map((numero) =>
			numero.length > 11 && numero.startsWith("55") ? numero.slice(2) : numero,
		),
		...(texto.match(EMAIL) ?? []).map((endereco) => endereco.toLowerCase()),
	];
}

/**
 * Percorre um JSON e junta os identificadores de cada texto, menos os de chaves mantidas.
 *
 * @param valor - Qualquer valor JSON.
 * @param chave - Chave em que o valor está.
 *
 * @returns Os identificadores encontrados.
 */
export function identificadores(valor: unknown, chave = ""): string[] {
	if (CHAVE_MANTIDA.test(chave)) return [];
	if (Array.isArray(valor)) return valor.flatMap((item) => identificadores(item, chave));
	if (typeof valor === "object" && valor !== null)
		return Object.entries(valor).flatMap(([nome, item]) => identificadores(item, nome));
	if (typeof valor === "string") return identificadoresDoTexto(valor);
	return typeof valor === "number" ? identificadoresDoTexto(String(valor)) : [];
}

/**
 * Cada texto de um JSON, menos os de chaves mantidas.
 *
 * @param valor - Qualquer valor JSON.
 * @param chave - Chave em que o valor está.
 *
 * @returns Os textos, na ordem em que aparecem.
 */
export function textos(valor: unknown, chave = ""): string[] {
	if (CHAVE_MANTIDA.test(chave)) return [];
	if (typeof valor === "string") return [valor];
	if (Array.isArray(valor)) return valor.flatMap((item) => textos(item, chave));
	if (typeof valor === "object" && valor !== null)
		return Object.entries(valor).flatMap(([nome, item]) => textos(item, nome));
	return [];
}

/** Chaves cujo texto é o nome de uma pessoa. */
const CHAVE_DE_NOME = /^(?:nome|representante|titular|proprietarios?|chave_nome|conjuge_nome)$/;

/**
 * Nomes completos de pessoas num JSON: os textos das chaves de nome, em qualquer nível.
 *
 * @param valor - Qualquer valor JSON.
 * @param chave - Chave em que o valor está.
 *
 * @returns Os nomes completos, normalizados.
 */
export function nomesDePessoas(valor: unknown, chave = ""): string[] {
	if (Array.isArray(valor)) return valor.flatMap((item) => nomesDePessoas(item, chave));
	if (typeof valor === "object" && valor !== null)
		return Object.entries(valor).flatMap(([nome, item]) => nomesDePessoas(item, nome));
	if (typeof valor !== "string" || !CHAVE_DE_NOME.test(chave)) return [];
	const nome = normalizarNome(valor);
	return ehNomeCompleto(nome) ? [nome] : [];
}
