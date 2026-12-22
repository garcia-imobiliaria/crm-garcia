// Cópia local sobre dois bancos deste arquivo, com as mesmas pessoas: a bruta e a que é anonimizada.
// A anonimização troca as pessoas sem disparar gatilhos, refaz as chaves dos contatos, e a
// verificação só grava o despejo quando nada real sobrou.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Pool } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

import { criarBancoDescartavel, opcoesPool } from "@crm/database";

import {
	anonimizarCopia,
	lerDestino,
	substituirPeloDespejo,
	verificarEDespejar,
} from "../../scripts/copia-local/banco";

import type { BancoDescartavel } from "@crm/database";

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "crm-copia-local-"));
const bancos: BancoDescartavel[] = [];
let bruto: Pool;
let copia: Pool;

const ids = {
	usuario: "a0000000-0000-4000-8000-000000000001",
	maria: "c0000000-0000-4000-8000-000000000001",
	joao: "c0000000-0000-4000-8000-000000000002",
	imovel: "b0000000-0000-4000-8000-000000000001",
	contrato: "d0000000-0000-4000-8000-000000000001",
	area: "e0000000-0000-4000-8000-000000000001",
	link: "f0000000-0000-4000-8000-000000000001",
	envio: "f0000000-0000-4000-8000-000000000002",
};

/**
 * Pool de um banco descartável. Como o pool compartilhado, registra a conexão ociosa que o
 * `DROP DATABASE ... WITH (FORCE)` da limpeza derruba, em vez de deixá-la como erro não tratado.
 *
 * @param nome - Nome do banco.
 *
 * @returns O pool.
 */
function abrir(nome: string | undefined): Pool {
	const pool = new Pool(opcoesPool(process.env, nome));
	pool.on("error", (erro) => {
		console.error("Conexão ociosa de teste caiu:", erro.message);
	});
	return pool;
}

/**
 * As mesmas pessoas reais nos dois bancos.
 *
 * @param pool - Banco a preencher.
 */
async function semear(pool: Pool): Promise<void> {
	await pool.query(
		"INSERT INTO usuarios (id, nome, email, senha_hash, perfil) VALUES ($1, 'Hermano Garcia Neto', 'hermano@agencia.com.br', 'x', 'administrador')",
		[ids.usuario],
	);
	await pool.query(
		`INSERT INTO contatos (id, nome, tipo_pessoa, telefone, telefones, email, cpf, rg, conjuge_nome, dados_bancarios)
		 VALUES ($1, 'Maria Aparecida dos Reis', 'fisica', '(83) 98888-7777', $2, 'maria@provedor.com.br', '52998224725', 'SSPPB12345', 'José Carlos dos Reis', $3),
		        ($4, 'João Batista Lima', 'fisica', '83977776666', '[]', NULL, '11144477735', NULL, NULL, '{}')`,
		[
			ids.maria,
			JSON.stringify([{ ddi: "55", numero: "(83) 98888-7777" }]),
			JSON.stringify({
				banco: "Caixa",
				agencia: "0001",
				conta: "123-4",
				titular: "Maria Aparecida dos Reis",
				pix_tipo: "email",
				pix: "maria@provedor.com.br",
			}),
			ids.joao,
		],
	);
	await pool.query(
		"INSERT INTO contato_historico (contato_id, texto) VALUES ($1, 'Ligou do 83988887777')",
		[ids.maria],
	);
	await pool.query(
		`INSERT INTO imoveis (id, titulo, descricao, tipo_imovel, finalidade, criado_por, logradouro, link_anuncio_externo, dados_complementares)
		 VALUES ($1, 'Casa em Manaíra', 'Chave com Maria Aparecida dos Reis, 83988887777', 'casa', 'venda', $2, 'Rua Treze de Maio, 452', 'https://wa.me/5583988887777', $3)`,
		[ids.imovel, ids.usuario, JSON.stringify({ chave_nome: "Rita de Cássia Porto" })],
	);
	const dados = {
		locadores: [
			{
				contato_id: ids.maria,
				nome: "Maria Aparecida dos Reis",
				cpf: "529.982.247-25",
				email: "maria@provedor.com.br",
			},
		],
		fiadores: [
			{ contato_id: "", nome: "Pedro Henrique Souza", cpf: "", telefone: "(81) 99999-1234" },
		],
		clausulas: "Fiador: Pedro Henrique Souza.",
	};
	await pool.query(
		"INSERT INTO contratos (id, criado_por, imovel_id, titulo, dados) VALUES ($1, $2, $3, 'Locação', $4)",
		[ids.contrato, ids.usuario, ids.imovel, JSON.stringify(dados)],
	);
	await pool.query(
		"INSERT INTO contrato_versoes (contrato_id, versao, dados, criado_por) VALUES ($1, 1, $2, $3)",
		[ids.contrato, JSON.stringify(dados), ids.usuario],
	);
	// Uma ficha cadastral enviada por link: a pessoa é a contata Maria, o cônjuge não é contato.
	await pool.query(
		"INSERT INTO cadastro_links (id, token_hash, papel, modalidade, criado_por, expira_em) VALUES ($1, repeat('a', 64), 'locatario', 'caucao', $2, now() + interval '7 days')",
		[ids.link, ids.usuario],
	);
	await pool.query(
		"INSERT INTO cadastro_envios (id, link_id, status, enviado_em, dados) VALUES ($1, $2, 'pendente', now(), $3)",
		[
			ids.envio,
			ids.link,
			JSON.stringify({
				nome: "Maria Aparecida dos Reis",
				cpf: "529.982.247-25",
				telefone: "(83) 98888-7777",
				email: "maria@provedor.com.br",
				filiacao: "Antônio dos Reis e Luzia dos Reis",
				conjuge: {
					nome: "Cláudio Mendes Tavares",
					cpf: "390.533.447-05",
					email: "claudio@provedor.com.br",
				},
			}),
		],
	);
	await pool.query(
		`INSERT INTO objetos (id, chave, tipo, tamanho, hash) VALUES ('a1000000-0000-4000-8000-000000000001', 'local/a1', 'application/pdf', 1, repeat('b', 64))`,
	);
	await pool.query(
		`INSERT INTO cadastro_documentos (envio_id, pessoa, tipo, nome, mime, objeto_id)
		 VALUES ($1, 'principal', 'identidade', 'RG de Maria Aparecida dos Reis.pdf', 'application/pdf', 'a1000000-0000-4000-8000-000000000001')`,
		[ids.envio],
	);
	await pool.query(
		`INSERT INTO areas_mapeadas (id, criador_id, nome, pontos, cor, opacidade, pasta, ficha)
		 VALUES ($1, $2, 'Loteamento Sol', '[]', '#ff0000', 50, 'Geral', $3)`,
		[
			ids.area,
			ids.usuario,
			JSON.stringify({
				proprietario: "Paulo Roberto Dias",
				descricao: "Falar com Paulo Roberto Dias",
			}),
		],
	);
}

/**
 * Endereço de um banco descartável, para o `pg_dump`.
 *
 * @param nome - Nome do banco.
 *
 * @returns A URL de conexão.
 */
function urlDe(nome: string): string {
	const { host, port, user, password } = opcoesPool(process.env, nome);
	const senha = encodeURIComponent(String(password ?? ""));
	return `postgresql://${String(user)}:${senha}@${String(host)}:${String(port ?? 5432)}/${nome}`;
}

beforeAll(async () => {
	for (let vez = 0; vez < 2; vez++) bancos.push(await criarBancoDescartavel(process.env));
	const [deBruto, deCopia] = bancos;
	bruto = abrir(deBruto?.nome);
	copia = abrir(deCopia?.nome);
	await semear(bruto);
	await semear(copia);
});

afterAll(async () => {
	await Promise.all([bruto.end(), copia.end()]);
	for (const banco of bancos) await banco.apagar();
	fs.rmSync(pasta, { recursive: true, force: true });
});

test("anonimiza sem gatilhos, refaz as chaves, e a verificação limpa grava o despejo", async () => {
	const historicoAntes = await copia.query<{ total: number }>(
		"SELECT count(*)::int AS total FROM contato_historico",
	);
	const datasAntes = await copia.query<{ atualizado_em: Date }>(
		"SELECT atualizado_em FROM contatos ORDER BY id",
	);
	const resumo = await anonimizarCopia(copia, "hash-descartado");
	expect(resumo).toMatchObject({ contatos: 2, usuarios: 1, contratos: 1, versoes: 1, areas: 1 });

	const {
		rows: [maria],
	} = await copia.query<{ nome: string; telefone: string; email: string; cpf: string }>(
		"SELECT nome, telefone, email, cpf FROM contatos WHERE id = $1",
		[ids.maria],
	);
	expect(maria?.nome).not.toBe("Maria Aparecida dos Reis");
	expect(maria?.telefone).toMatch(/^\(\d{2}\) 90\d{3}-\d{4}$/);
	expect(maria?.email).toMatch(/@example\.com$/);

	// As chaves de busca apontam para os valores fictícios, e nada foi para o histórico.
	const { rows: chaves } = await copia.query<{ tipo: string; certa: boolean }>(
		"SELECT k.tipo, k.valor = contato_chave(k.tipo, CASE k.tipo WHEN 'email' THEN c.email WHEN 'cpf' THEN c.cpf WHEN 'rg' THEN c.rg ELSE c.telefone END) AS certa FROM contato_chaves k JOIN contatos c ON c.id = k.contato_id WHERE c.id = $1 ORDER BY k.tipo",
		[ids.maria],
	);
	expect(chaves).toEqual([
		{ tipo: "cpf", certa: true },
		{ tipo: "email", certa: true },
		{ tipo: "rg", certa: true },
		{ tipo: "telefone", certa: true },
	]);
	const historicoDepois = await copia.query<{ total: number }>(
		"SELECT count(*)::int AS total FROM contato_historico",
	);
	expect(historicoDepois.rows).toEqual(historicoAntes.rows);
	const datasDepois = await copia.query<{ atualizado_em: Date }>(
		"SELECT atualizado_em FROM contatos ORDER BY id",
	);
	expect(datasDepois.rows).toEqual(datasAntes.rows);

	// A locadora é a contata, com o mesmo nome fictício; o usuário fica numerado e sem acesso.
	const {
		rows: [contrato],
	} = await copia.query<{ locadora: string; clausulas: string }>(
		"SELECT dados->'locadores'->0->>'nome' AS locadora, dados->>'clausulas' AS clausulas FROM contratos",
	);
	expect(contrato).toEqual({ locadora: maria?.nome, clausulas: "Fiador: [nome]." });
	const { rows: usuarios } = await copia.query(
		"SELECT nome, email, senha_hash, ativo FROM usuarios",
	);
	expect(usuarios).toEqual([
		{
			nome: "Usuário importado 1",
			email: "importado-1@example.com",
			senha_hash: "hash-descartado",
			ativo: false,
		},
	]);
	const { rows: imoveis } = await copia.query(
		"SELECT descricao, logradouro, link_anuncio_externo, dados_complementares->>'chave_nome' = 'Rita de Cássia Porto' AS chave_real FROM imoveis",
	);
	expect(imoveis).toEqual([
		{
			descricao: "Chave com [nome], [fone]",
			logradouro: "Rua Treze de Maio, 452",
			link_anuncio_externo: null,
			chave_real: false,
		},
	]);

	// A ficha enviada por link: a pessoa que é contata recebe os dados fictícios dela, o cônjuge um
	// fictício, e nada real fica no envio nem no nome do arquivo.
	const {
		rows: [envio],
	} = await copia.query<{ dados: Record<string, unknown>; nome: string }>(
		"SELECT e.dados, d.nome FROM cadastro_envios e JOIN cadastro_documentos d ON d.envio_id = e.id",
	);
	expect(envio?.dados).toMatchObject({ nome: maria?.nome, email: maria?.email });
	expect(JSON.stringify(envio)).not.toMatch(
		/Maria Aparecida|529\.982|98888|provedor|Antônio|Luzia|Cláudio|390\.533/,
	);

	const saida = path.join(pasta, "limpa.dump");
	const sobreviventes = await verificarEDespejar({
		bruto,
		copia,
		urlCopia: urlDe(bancos[1]?.nome ?? ""),
		saida,
	});
	expect(sobreviventes).toEqual({ identificadores: 0, nomes: 0 });
	expect(fs.statSync(saida).size).toBeGreaterThan(0);
});

test("a carga troca o destino pelo despejo e mantém só as contas da equipe", async () => {
	const destino = await criarBancoDescartavel(process.env);
	bancos.push(destino);
	const pool = abrir(destino.nome);
	try {
		await pool.query(
			"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ('Admin', 'admin@agencia.com.br', 'h1', 'administrador'), ('Seed', 'gerente.ab12@teste.example', 'h2', 'gerente')",
		);
		await pool.query("INSERT INTO contatos (nome, email) VALUES ('Seed', 'seed.x1@teste.example')");
		expect(await lerDestino(pool)).toMatchObject({ contatosReais: 0 });
		await pool.query(
			"INSERT INTO contatos (nome, email) VALUES ('Cliente', 'cliente@provedor.com.br')",
		);
		expect(await lerDestino(pool)).toMatchObject({ contatosReais: 1 });

		const resultado = await substituirPeloDespejo(
			pool,
			urlDe(destino.nome),
			path.join(pasta, "limpa.dump"),
		);
		expect(resultado).toEqual({ imoveis: 1, contatos: 2, contas: 1 });
		const { rows } = await pool.query("SELECT email, ativo FROM usuarios ORDER BY email");
		expect(rows).toEqual([
			{ email: "admin@agencia.com.br", ativo: true },
			{ email: "importado-1@example.com", ativo: false },
		]);
		const { rows: nomes } = await pool.query<{ nome: string }>("SELECT nome FROM contatos");
		expect(nomes.map(({ nome }) => nome)).not.toContain("Maria Aparecida dos Reis");
	} finally {
		await pool.end();
	}
});

test("um dado real que sobrou impede o despejo", async () => {
	await copia.query(
		"UPDATE contato_historico SET texto = 'Escrever para maria@provedor.com.br ou Joao Batista Lima'",
	);
	const saida = path.join(pasta, "suja.dump");
	const sobreviventes = await verificarEDespejar({
		bruto,
		copia,
		urlCopia: urlDe(bancos[1]?.nome ?? ""),
		saida,
	});
	expect(sobreviventes).toEqual({ identificadores: 1, nomes: 1 });
	expect(fs.existsSync(saida)).toBe(false);
});
