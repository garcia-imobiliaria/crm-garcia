// Comparação sem acento: a mesma regra para o texto digitado e para a coluna do banco.

const COM_ACENTO = "áàâãäéèêëíìîïóòôõöúùûüçñ";
const SEM_ACENTO = "aaaaaeeeeiiiiooooouuuucn";

/**
 * Texto sem acento e em minúsculas, para comparar com {@link colunaSemAcento}.
 *
 * @param texto - Texto digitado.
 *
 * @returns O texto normalizado.
 */
export const semAcento = (texto: string): string =>
	texto
		.normalize("NFD")
		.replaceAll(/[\u0300-\u036F]/g, "")
		.toLowerCase();

/**
 * Expressão SQL que normaliza uma coluna como {@link semAcento} normaliza o texto.
 *
 * @param expressao - Coluna ou expressão SQL escrita no código, nunca texto do usuário.
 *
 * @returns A expressão SQL.
 */
export const colunaSemAcento = (expressao: string): string =>
	`translate(lower(${expressao}), '${COM_ACENTO}', '${SEM_ACENTO}')`;
