const readline = require("node:readline/promises");
const { Writable } = require("node:stream");
const bcrypt = require("bcryptjs");
const pool = require("../src/db/pool");
const transacao = require("../src/db/transacao");
const { validarCredenciais } = require("../src/validacoes/usuario");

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
	let dados;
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
	await transacao(async (client) => {
		await client.query("LOCK TABLE usuarios IN EXCLUSIVE MODE");
		const { rows } = await client.query("SELECT count(*)::int AS total FROM usuarios");
		if (rows[0].total)
			throw new Error(
				"Já há usuários cadastrados. Entre com um administrador para criar novas contas.",
			);
		await client.query(
			"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ($1, $2, $3, 'administrador')",
			[dados.nome.trim(), dados.email.trim().toLowerCase(), await bcrypt.hash(dados.senha, 10)],
		);
	});
	console.log("Administrador inicial criado.");
}
criar()
	.catch((e) => {
		console.error(e.message);
		process.exitCode = 1;
	})
	.finally(() => pool.end());
