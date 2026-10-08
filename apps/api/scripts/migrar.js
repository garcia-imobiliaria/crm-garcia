const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const pool = require("../src/db/pool");
const transacao = require("../src/db/transacao");
const pasta = path.resolve(__dirname, "../../../../packages/database/migrations");

async function migrar(inicializar = false) {
	await transacao(async (client) => {
		await client.query("SELECT pg_advisory_xact_lock(74192004)");
		if (inicializar) {
			const { rows } = await client.query("SELECT to_regclass('imoveis') AS tabela");
			if (rows[0].tabela)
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
			const { rows } = await client.query("SELECT to_regclass($1) AS tabela", [tabela]);
			if (!rows[0].tabela)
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
		for (const arquivo of arquivos) {
			const sql = fs.readFileSync(path.join(pasta, arquivo), "utf8");
			const checksum = createHash("sha256").update(sql).digest("hex");
			const { rows } = await client.query(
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
if (require.main === module) {
	migrar(process.argv.includes("--init"))
		.catch((erro) => {
			console.error(erro.message);
			process.exitCode = 1;
		})
		.finally(() => pool.end());
}
module.exports = migrar;
