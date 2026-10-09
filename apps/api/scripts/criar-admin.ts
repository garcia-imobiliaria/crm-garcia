import readline from "node:readline/promises";
import { Writable } from "node:stream";
import type { PoolClient } from "pg";
import pool from "../src/db/pool";
import transacao from "../src/db/transacao";
import type { Perfil } from "../src/tipos";
import { validarCredenciais } from "../src/validacoes/usuario";
import { unico } from "../src/db/unico";
import { OPCOES_SENHA } from "../src/services/senhas";

async function criar() {
	if (!process.stdin.isTTY)
		throw new Error("Execute em um terminal interativo para informar a senha sem expô-la.");
	let ocultar = false;
	const output = new Writable({
		write(chunk, encoding, callback) {
			if (!ocultar) process.stdout.write(chunk, encoding);
			callback();
		},
	});
	const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
	let dados: { nome: string; email: string; senha: string; perfil: Perfil };
	try {
		const nome = await rl.question("Nome do administrador: ");
		const email = await rl.question("E-mail: ");
		process.stdout.write("Senha (mínimo 8 caracteres; entrada oculta): ");
		ocultar = true;
		const senha = await rl.question("");
		dados = { nome, email, senha, perfil: "administrador" };
	} finally {
		ocultar = false;
		process.stdout.write("\n");
		rl.close();
	}
	const erros = validarCredenciais(dados, true);
	if (erros.length) throw new Error(erros.join(" "));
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
