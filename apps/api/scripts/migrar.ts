import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { migracoesDesconhecidas } from "../src/db/migracoes";
import pool from "../src/db/pool";
import transacao from "../src/db/transacao";
import { unico } from "../src/db/unico";

import type { PoolClient } from "pg";

const pasta = path.resolve(import.meta.dirname, "../../../packages/database/migrations");

/**
 * Aplica as migrações pendentes numa transação com trava. Recusa um banco que registrou
 * migrações inexistentes aqui (outro histórico).
 *
 * @param inicializar - Cria antes o schema base; só para um banco vazio.
 */
async function migrar(inicializar = false) {
	await transacao(async (client: PoolClient) => {
		await client.query("SELECT pg_advisory_xact_lock(74192004)");
		if (inicializar) {
			const { rows } = await client.query<{ tabela: string | null }>(
				"SELECT to_regclass('imoveis') AS tabela",
			);
			if (unico({ rows }).tabela)
				throw new Error(
					"Banco já inicializado. Use db:migrate; db:init é somente para um banco vazio.",
				);
			for (const arquivo of ["schema.sql", "002_extensao_imobzi.sql", "003_usuarios.sql"])
				await client.query(fs.readFileSync(path.join(pasta, arquivo), "utf8"));
		}
		for (const tabela of [
			"imoveis",
			"imovel_fotos",
			"contatos",
			"imovel_proprietarios",
			"imovel_midias",
			"usuarios",
		]) {
			const { rows } = await client.query<{ tabela: string | null }>(
				"SELECT to_regclass($1) AS tabela",
				[tabela],
			);
			if (!unico({ rows }).tabela)
				throw new Error(
					`Tabela ${tabela} ausente. Em banco vazio use db:init; em banco parcial revise as migrações 001–003.`,
				);
		}
		await client.query(
			"CREATE TABLE IF NOT EXISTS schema_migrations (arquivo TEXT PRIMARY KEY, checksum TEXT NOT NULL, aplicado_em TIMESTAMPTZ NOT NULL DEFAULT now())",
		);
		const arquivos = fs
			.readdirSync(pasta)
			.filter((f) => /^\d{3}_.*\.sql$/.test(f) && Number(f.slice(0, 3)) >= 4)
			.sort();
		const aplicadas = await client.query<{ arquivo: string }>(
			"SELECT arquivo FROM schema_migrations",
		);
		const desconhecidas = migracoesDesconhecidas(
			aplicadas.rows.map((r) => r.arquivo),
			arquivos,
		);
		if (desconhecidas.length > 0)
			throw new Error(
				`O banco tem migrações que não existem neste repositório (${desconhecidas.join(", ")}): ` +
					"ele veio de outro histórico, como a antiga branch main. Crie um banco vazio e rode db:init.",
			);
		for (const arquivo of arquivos) {
			const sql = fs.readFileSync(path.join(pasta, arquivo), "utf8");
			const checksum = createHash("sha256").update(sql).digest("hex");
			const { rows } = await client.query<{ checksum: string }>(
				"SELECT checksum FROM schema_migrations WHERE arquivo = $1",
				[arquivo],
			);
			if (rows[0]) {
				if (rows[0].checksum !== checksum)
					throw new Error(`Migração já aplicada foi alterada: ${arquivo}. Crie uma nova migração.`);
				continue;
			}
			await client.query(sql);
			await client.query("INSERT INTO schema_migrations (arquivo, checksum) VALUES ($1, $2)", [
				arquivo,
				checksum,
			]);
			console.log(`Aplicada: ${arquivo}`);
		}
	});
}
if (import.meta.main) {
	migrar(process.argv.includes("--init"))
		.catch((erro: unknown) => {
			console.error(erro instanceof Error ? erro.message : erro);
			process.exitCode = 1;
		})
		.finally(() => pool.end());
}
export default migrar;
