import assert from "node:assert/strict";

/**
 * Afirma que a lista tem um item na posição e o devolve.
 *
 * @param lista - Lista a consultar.
 * @param indice - Posição esperada.
 *
 * @returns O item, garantidamente presente.
 */
export function item<T>(lista: readonly T[], indice = 0): T {
	const valor = lista[indice];
	assert.ok(
		valor !== undefined,
		`Item ${String(indice)} ausente (tamanho ${String(lista.length)}).`,
	);
	return valor;
}

/**
 * Afirma que o valor está presente e o devolve sem `undefined`.
 *
 * @param valor - Valor a conferir.
 * @param descricao - O que deveria estar presente, para a mensagem de falha.
 *
 * @returns O valor, garantidamente definido.
 */
export function presente<T>(valor: T | undefined, descricao = "valor"): T {
	assert.ok(valor !== undefined, `${descricao} ausente.`);
	return valor;
}
