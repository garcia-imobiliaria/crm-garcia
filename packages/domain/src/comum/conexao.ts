import { criarBanco } from "@crm/database";

import pool from "./pool";
import transacao from "./transacao";

import type { Pool, PoolClient } from "pg";

import type { Banco } from "@crm/database";

import type { Executor } from "./tipos";

/**
 * Acesso ao banco nos dois formatos usados durante a migração para o Drizzle: o cliente tipado
 * (`banco`) e o `pg` cru (`executor`) dos serviços ainda não migrados. Os dois usam a mesma
 * conexão, então participam da mesma transação.
 */
export interface Conexao {
	banco: Banco;
	executor: Executor;
}

/**
 * Conexão sobre um pool ou sobre o cliente de uma transação.
 *
 * @param alvo - Pool ou cliente do `pg`.
 *
 * @returns Os dois formatos de acesso sobre o mesmo alvo.
 */
export function conexaoDe(alvo: Pool | PoolClient): Conexao {
	return { banco: criarBanco(alvo), executor: alvo };
}

/**
 * Conexão sobre o pool da aplicação, fora de transação.
 *
 * @returns A conexão.
 */
export function conexaoPadrao(): Conexao {
	return conexaoDe(pool);
}

/**
 * Executa `executar` numa transação: confirma no sucesso e desfaz em qualquer erro.
 *
 * @param executar - Trabalho a fazer com a conexão da transação.
 *
 * @returns O que `executar` devolve.
 */
export function emTransacao<T>(executar: (conexao: Conexao) => Promise<T>): Promise<T> {
	return transacao((client) => executar(conexaoDe(client)));
}
