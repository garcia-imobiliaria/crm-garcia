import path from "node:path";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import type { Pool } from "pg";

/** Pasta das migrações geradas pelo `drizzle-kit` (com `meta/_journal.json`). */
export const PASTA_MIGRACOES = path.resolve(import.meta.dirname, "../migrations");

/**
 * Indica por que um banco não pode receber as migrações do Drizzle.
 *
 * @param estado - O que o banco já tem.
 * @param estado.migracoesSql - Se existe a tabela `schema_migrations` das migrações SQL anteriores.
 *
 * @returns A mensagem para quem rodou o comando, ou `null` quando pode migrar.
 */
export function problemaDeHistorico(estado: { migracoesSql: boolean }): string | null {
	if (!estado.migracoesSql) return null;
	return (
		"Este banco foi criado pelas migrações SQL anteriores (schema_migrations) e o esquema agora vem " +
		"do Drizzle. Crie um banco vazio, rode db:migrate e depois db:seed."
	);
}

/**
 * Aplica as migrações pendentes. Num banco vazio, cria o esquema inteiro.
 *
 * @param pool - Conexão com o banco a migrar.
 * @param pasta - Pasta das migrações; outra só em testes que param o banco numa migração antiga.
 */
export async function migrar(pool: Pool, pasta = PASTA_MIGRACOES): Promise<void> {
	const { rows } = await pool.query<{ tabela: string | null }>(
		"SELECT to_regclass('public.schema_migrations')::text AS tabela",
	);
	const problema = problemaDeHistorico({ migracoesSql: rows[0]?.tabela != null });
	if (problema) throw new Error(problema);
	await migrate(drizzle(pool), { migrationsFolder: pasta });
}
