import { drizzle } from "drizzle-orm/node-postgres";

import * as schema from "./schema";

import type { Pool, PoolClient } from "pg";

export * from "./conexao";
export * from "./bancoDescartavel";
export { migrar, PASTA_MIGRACOES } from "./migrar";
export * as schema from "./schema";

/**
 * Cliente do Drizzle com o esquema para consultas tipadas. Sobre o cliente de uma transação já
 * aberta, as consultas do Drizzle entram nessa mesma transação.
 *
 * @param pool - Pool de conexões, ou o cliente de uma transação.
 *
 * @returns O cliente.
 */
export function criarBanco(pool: Pool | PoolClient) {
	return drizzle(pool, { schema });
}

/** Cliente do banco, como `criarBanco` o devolve. */
export type Banco = ReturnType<typeof criarBanco>;
