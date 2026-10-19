import { drizzle } from "drizzle-orm/node-postgres";

import * as schema from "./schema";

import type { Pool } from "pg";

export * from "./conexao";
export * from "./bancoDescartavel";
export { migrar, PASTA_MIGRACOES } from "./migrar";
export * as schema from "./schema";

/**
 * Cliente do Drizzle sobre um pool do `pg`, com o esquema para consultas tipadas.
 *
 * @param pool - Pool de conexões.
 *
 * @returns O cliente.
 */
export function criarBanco(pool: Pool) {
	return drizzle(pool, { schema });
}

/** Cliente do banco, como `criarBanco` o devolve. */
export type Banco = ReturnType<typeof criarBanco>;
