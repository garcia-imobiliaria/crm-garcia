import pool from "../src/db/pool";
import transacao from "../src/db/transacao";
import { unico } from "../src/db/unico";
import { lerAdministradorInicial } from "../src/services/administradorInicial";
import { OPCOES_SENHA } from "../src/services/senhas";

import type { PoolClient } from "pg";

async function criar() {
	const dados = lerAdministradorInicial(process.env);
	await transacao(async (client: PoolClient) => {
		await client.query("LOCK TABLE usuarios IN EXCLUSIVE MODE");
		const { rows } = await client.query<{ total: number }>(
			"SELECT count(*)::int AS total FROM usuarios",
		);
		if (unico({ rows }).total)
			throw new Error(
				"Já há usuários cadastrados. Entre com um administrador para criar novas contas.",
			);
		await client.query(
			"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ($1, $2, $3, 'administrador')",
			[
				dados.nome.trim(),
				dados.email.trim().toLowerCase(),
				await Bun.password.hash(dados.senha, OPCOES_SENHA),
			],
		);
	});
	console.log("Administrador inicial criado.");
}
criar()
	.catch((e: unknown) => {
		console.error(e instanceof Error ? e.message : e);
		process.exitCode = 1;
	})
	.finally(() => pool.end());
