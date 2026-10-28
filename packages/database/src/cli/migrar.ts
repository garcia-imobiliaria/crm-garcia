// `bun run db:migrate`: aplica as migrações no banco do ambiente (`DATABASE_URL` ou `DB_*`).
// Localmente a conexão está no `.env` da API; variáveis já definidas (CI, deploy) prevalecem.
import fs from "node:fs";
import path from "node:path";

import { Pool } from "pg";

import { opcoesPool } from "../conexao";
import { migrar } from "../migrar";

const envLocal = path.resolve(import.meta.dirname, "../../../../apps/api/.env");
if (fs.existsSync(envLocal)) process.loadEnvFile(envLocal);

const pool = new Pool(opcoesPool(process.env));
try {
	await migrar(pool);
	console.log("Banco atualizado.");
} catch (erro) {
	console.error(erro instanceof Error ? erro.message : erro);
	process.exitCode = 1;
} finally {
	await pool.end();
}
