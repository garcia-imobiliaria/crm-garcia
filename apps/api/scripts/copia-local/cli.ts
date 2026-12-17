// Execução dos scripts da cópia local: variáveis obrigatórias e falhas sem dados no log.
import { descreverFalha } from "./banco";

/**
 * Lê uma variável de ambiente obrigatória.
 *
 * @param nome - Nome da variável.
 *
 * @returns O valor, sem espaços nas pontas.
 *
 * @throws {Error} Quando a variável falta.
 */
export function variavel(nome: string): string {
	const valor = process.env[nome]?.trim();
	if (!valor)
		throw new Error(`Defina ${nome} (veja deploy/RUNBOOK.md, 2.1, ou deploy/PRODUCAO.md, 2.7).`);
	return valor;
}

/**
 * Roda o script e, numa falha, mostra só `descreverFalha` e marca o processo como falho.
 *
 * @param principal - O que o script faz.
 */
export async function rodar(principal: () => Promise<void>): Promise<void> {
	try {
		await principal();
	} catch (erro) {
		console.error(descreverFalha(erro));
		process.exitCode = 1;
	}
}
