// Cópia do Hermano para a produção (M1-07), de ponta a ponta sobre bancos deste arquivo: o banco
// parado na 0010 (como a cópia chegou) é preparado com as fotos guardadas em objetos, a carga
// gerada troca um banco de produção recém-criado e recusa rodar de novo.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Pool } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

import { criarBancoDescartavel, opcoesPool } from "@crm/database";
import { png } from "@crm/testing";

import { gravarCarga, prepararParaProducao } from "../../scripts/copia-local/producao";
import { bancosAte } from "../support/migracoes";

import type { BancoDescartavel } from "@crm/database";

import type { BancosAntigos } from "../support/migracoes";

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "crm-copia-producao-"));
const saida = path.join(pasta, "producao");
let antigos: BancosAntigos | undefined;
let copia: Pool;
let destino: BancoDescartavel | undefined;
let jpeg: Uint8Array;

const ids = {
	hermano: "a0000000-0000-4000-8000-000000000001",
	dono: "a0000000-0000-4000-8000-000000000002",
	contato: "c0000000-0000-4000-8000-000000000001",
	casa: "b0000000-0000-4000-8000-000000000001",
	apartamento: "b0000000-0000-4000-8000-000000000002",
	capa: "f0000000-0000-4000-8000-000000000001",
	repetida: "f0000000-0000-4000-8000-000000000002",
	semArquivo: "f0000000-0000-4000-8000-000000000003",
};

/**
 * URL de conexão de um banco deste servidor de testes, para o `pg_dump` e o `psql`.
 *
 * @param nome - Nome do banco.
 *
 * @returns A URL.
 */
function urlDe(nome: string): string {
	const { host, port, user, password } = opcoesPool(process.env, nome);
	const senha = encodeURIComponent(String(password ?? ""));
	return `postgresql://${String(user)}:${senha}@${String(host)}:${String(port ?? 5432)}/${nome}`;
}

/**
 * Roda a carga no banco como o runbook manda: `psql` numa transação só, parando no primeiro erro.
 *
 * @param url - Banco de destino.
 *
 * @returns Código de saída, saída e erros do `psql`.
 */
async function carregar(url: string) {
	const processo = Bun.spawn(
		[
			"psql",
			"--no-psqlrc",
			"--quiet",
			"--set",
			"ON_ERROR_STOP=1",
			"--single-transaction",
			"--file",
			path.join(saida, "carga.sql"),
			"--dbname",
			url,
		],
		{ stdout: "pipe", stderr: "pipe" },
	);
	const [codigo, texto, erros] = await Promise.all([
		processo.exited,
		new Response(processo.stdout).text(),
		new Response(processo.stderr).text(),
	]);
	return { codigo, texto, erros };
}

/** `created_at` das duas migrações do ramo `Cadastro` do Hermano, como estão na cópia. */
const MIGRACOES_DO_CADASTRO = [1_795_573_469_153, 1_795_574_916_217];

/**
 * Registra as migrações do ramo `Cadastro` na tabela do Drizzle, como na cópia do Hermano.
 *
 * @param pool - Banco da cópia.
 */
async function registrarMigracoesDoCadastro(pool: Pool): Promise<void> {
	for (const quando of MIGRACOES_DO_CADASTRO)
		await pool.query(
			"INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('cadastro', $1)",
			[quando],
		);
}

beforeAll(async () => {
	jpeg = await new Bun.Image(png({ width: 40, height: 30 })).jpeg().bytes();
	antigos = await bancosAte(10);
	copia = await antigos.criar();
	// O ramo `Cadastro` do Hermano, que não está no `dev`.
	await copia.query("CREATE TABLE cadastro_links (id serial PRIMARY KEY)");
	await registrarMigracoesDoCadastro(copia);
	await copia.query(
		`INSERT INTO usuarios (id, nome, email, senha_hash, perfil) VALUES
		 ($1, 'Hermano', 'hermano@agencia.com.br', 'hash-hermano', 'administrador'),
		 ($2, 'Dono', 'Dono@Agencia.com.br', 'hash-antigo', 'administrador')`,
		[ids.hermano, ids.dono],
	);
	await copia.query(
		"INSERT INTO usuario_recuperacoes (usuario_id, token_hash, expira_em) VALUES ($1, 'token', now() + interval '1 hour')",
		[ids.hermano],
	);
	await copia.query("INSERT INTO contatos (id, nome) VALUES ($1, 'Maria')", [ids.contato]);
	await copia.query(
		"INSERT INTO contato_fotos (contato_id, mime, conteudo) VALUES ($1, 'image/jpeg', $2)",
		[ids.contato, Buffer.from(jpeg)],
	);
	await copia.query(
		`INSERT INTO imoveis (id, titulo, tipo_imovel, finalidade, criado_por, codigo_referencia) VALUES
		 ($1, 'Casa', 'casa', 'venda', $3, 'IMV-1'), ($2, 'Apartamento', 'apartamento', 'venda', $3, 'IMV-2')`,
		[ids.casa, ids.apartamento, ids.hermano],
	);
	await copia.query(
		`INSERT INTO imovel_fotos (id, imovel_id, url, ordem, is_capa) VALUES
		 ($1, $4, 'https://media.imobzi.com/a.jpg', 0, true),
		 ($2, $5, 'https://media.imobzi.com/a.jpg', 0, true),
		 ($3, $4, 'https://media.imobzi.com/b.jpg', 1, false)`,
		[ids.capa, ids.repetida, ids.semArquivo, ids.casa, ids.apartamento],
	);
	// A mesma imagem serve a dois imóveis; a terceira foto não foi baixada.
	fs.mkdirSync(path.join(pasta, "fotos"));
	fs.writeFileSync(path.join(pasta, "fotos", "a.img"), jpeg);
	fs.writeFileSync(
		path.join(pasta, "manifesto-fotos.csv"),
		[
			"﻿foto_id,imovel_id,ordem,capa,arquivo",
			`"${ids.capa}","${ids.casa}","0","true","a.img"`,
			`"${ids.repetida}","${ids.apartamento}","0","true","a.img"`,
			`"${ids.semArquivo}","${ids.casa}","1","false","b.img"`,
		].join("\r\n"),
	);
});

afterAll(async () => {
	await copia.end();
	await antigos?.apagar();
	await destino?.apagar();
	fs.rmSync(pasta, { recursive: true, force: true });
});

test("prepara a cópia: migrações, fotos em objetos no disco, contas importadas sem acesso", async () => {
	const resumo = await prepararParaProducao(copia, { pasta, uploads: path.join(saida, "uploads") });
	expect(resumo).toEqual({ fotos: 2, arquivos: 1, semArquivo: 1, fotosDeContatos: 1, contas: 2 });

	const { rows: fotos } = await copia.query<{
		id: string;
		link: string | null;
		objeto_id: string | null;
		url: string;
	}>("SELECT id, link, objeto_id, url FROM imovel_fotos ORDER BY id");
	const objeto = fotos[0]?.objeto_id;
	expect(objeto).toBeTruthy();
	expect(fotos).toEqual([
		{ id: ids.capa, link: null, objeto_id: objeto, url: `/api/fotos/${String(objeto)}` },
		{ id: ids.repetida, link: null, objeto_id: objeto, url: `/api/fotos/${String(objeto)}` },
		{
			id: ids.semArquivo,
			link: "https://media.imobzi.com/b.jpg",
			objeto_id: null,
			url: "https://media.imobzi.com/b.jpg",
		},
	]);
	const { rows: objetos } = await copia.query<{ id: string; chave: string; tipo: string }>(
		"SELECT o.id, o.chave, o.tipo FROM objetos o ORDER BY o.chave",
	);
	expect(objetos).toHaveLength(2);
	for (const { id, chave } of objetos) {
		expect(chave).toBe(`producao/${id}`);
		expect(fs.existsSync(path.join(saida, "uploads", "producao", id))).toBe(true);
	}
	const { rows: fotoContato } = await copia.query<{ mime: string; tamanho: string }>(
		"SELECT f.mime, o.tamanho::text FROM contato_fotos f JOIN objetos o ON o.id = f.objeto_id",
	);
	expect(fotoContato).toEqual([{ mime: "image/jpeg", tamanho: String(jpeg.length) }]);

	const { rows: contas } = await copia.query("SELECT email, ativo FROM usuarios ORDER BY email");
	expect(contas).toEqual([
		{ email: "Dono@Agencia.com.br", ativo: false },
		{ email: "hermano@agencia.com.br", ativo: false },
	]);
	// A tabela do ramo `Cadastro` sai; a nossa, criada pelas migrações, chega vazia.
	const { rows: restos } = await copia.query<{
		links: number;
		colunaNossa: number;
		recuperacoes: number;
	}>(
		`SELECT (SELECT count(*)::int FROM cadastro_links) AS links,
		 (SELECT count(*)::int FROM information_schema.columns
		  WHERE table_name = 'cadastro_links' AND column_name = 'token_hash') AS "colunaNossa",
		 (SELECT count(*)::int FROM usuario_recuperacoes) AS recuperacoes`,
	);
	expect(restos).toEqual([{ links: 0, colunaNossa: 1, recuperacoes: 0 }]);
});

test("recusa preparar de novo a mesma cópia", async () => {
	await expect(
		prepararParaProducao(copia, { pasta, uploads: path.join(saida, "uploads") }),
	).rejects.toThrow("já foi preparada");
});

test("a carga troca o banco novo da produção e mantém as contas dele; depois, recusa", async () => {
	const [nomeCopia] = (
		await copia.query<{ nome: string }>("SELECT current_database() AS nome")
	).rows.map(({ nome }) => nome);
	await gravarCarga({ url: urlDe(nomeCopia ?? ""), saida });
	const pacote = Bun.spawnSync(["tar", "-tf", path.join(saida, "fotos.tar")]);
	expect(pacote.stdout.toString().split("\n").filter(Boolean).sort()).toEqual(
		fs
			.readdirSync(path.join(saida, "uploads", "producao"))
			.map((arquivo) => `producao/${arquivo}`)
			.concat("producao/")
			.sort(),
	);

	destino = await criarBancoDescartavel(process.env);
	const producao = new Pool({ ...opcoesPool(process.env, destino.nome), max: 1 });
	producao.on("error", (erro) => {
		console.error("Conexão ociosa de teste caiu:", erro.message);
	});
	try {
		await producao.query(
			`INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES
			 ('Dono da Garcia', 'dono@agencia.com.br', 'hash-producao', 'administrador'),
			 ('Gerente', 'gerente@agencia.com.br', 'hash-gerente', 'gerente')`,
		);

		const primeira = await carregar(urlDe(destino.nome));
		expect(primeira.erros).toBe("");
		expect(primeira.codigo).toBe(0);
		expect(primeira.texto).toMatch(
			/imoveis\s*\|\s*fotos.*\n.*\n\s*2\s*\|\s*3\s*\|\s*2\s*\|\s*1\s*\|\s*2/,
		);

		const { rows: contas } = await producao.query(
			"SELECT id, nome, email, senha_hash, perfil, ativo FROM usuarios ORDER BY email",
		);
		expect(contas).toEqual([
			{
				id: ids.dono,
				nome: "Dono da Garcia",
				email: "dono@agencia.com.br",
				senha_hash: "hash-producao",
				perfil: "administrador",
				ativo: true,
			},
			expect.objectContaining({ email: "gerente@agencia.com.br", ativo: true }),
			expect.objectContaining({ id: ids.hermano, ativo: false }),
		]);
		const { rows: fotos } = await producao.query<{ total: number }>(
			"SELECT count(*)::int AS total FROM imovel_fotos WHERE objeto_id IS NOT NULL",
		);
		expect(fotos).toEqual([{ total: 2 }]);

		const segunda = await carregar(urlDe(destino.nome));
		expect(segunda.codigo).not.toBe(0);
		expect(segunda.erros).toContain("A produção já tem imóveis ou contatos");
		const { rows: imoveis } = await producao.query<{ total: number }>(
			"SELECT count(*)::int AS total FROM imoveis",
		);
		expect(imoveis).toEqual([{ total: 2 }]);
	} finally {
		await producao.end();
	}
});

test("recusa uma cópia com uma migração que não é nossa até a 0010 nem do ramo Cadastro", async () => {
	const outra = await antigos?.criar();
	if (!outra) throw new Error("Bancos antigos não criados.");
	try {
		await outra.query(
			"INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('outra', 1795600000000)",
		);
		await expect(
			prepararParaProducao(outra, { pasta, uploads: path.join(pasta, "vazia-1") }),
		).rejects.toThrow("esquema inesperado");
		const { rows } = await outra.query<{ objetos: string | null }>(
			"SELECT to_regclass('public.objetos')::text AS objetos",
		);
		expect(rows).toEqual([{ objetos: null }]);
	} finally {
		await outra.end();
	}
});

test("prepara uma cópia com as migrações do ramo Cadastro até a 0015 e aplica as nossas", async () => {
	// As 0013 a 0015 do `Cadastro` são mais novas que as nossas 0011 em diante: o Drizzle só aplica
	// migrações mais novas que a última registrada e pularia as nossas sem avisar.
	const cadastroAte15 = [
		...MIGRACOES_DO_CADASTRO,
		1_796_068_430_720,
		1_796_138_509_525,
		1_796_223_148_264,
	];
	const atual = await antigos?.criar();
	if (!atual) throw new Error("Bancos antigos não criados.");
	try {
		await atual.query("CREATE TABLE cadastro_links (id serial PRIMARY KEY)");
		await atual.query(
			"CREATE TABLE cadastro_envios (id serial PRIMARY KEY, contato_criado_id uuid REFERENCES contatos (id) ON DELETE SET NULL)",
		);
		for (const quando of cadastroAte15)
			await atual.query(
				"INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('cadastro', $1)",
				[quando],
			);

		await prepararParaProducao(atual, { pasta, uploads: path.join(pasta, "vazia-3") });

		const { rows } = await atual.query<{
			objetos: string | null;
			envios: number;
			colunaDoRamo: number;
			doCadastro: number;
		}>(
			`SELECT to_regclass('public.objetos')::text AS objetos,
			 (SELECT count(*)::int FROM cadastro_envios) AS envios,
			 (SELECT count(*)::int FROM information_schema.columns
			  WHERE table_name = 'cadastro_envios' AND column_name = 'contato_criado_id') AS "colunaDoRamo",
			 (SELECT count(*)::int FROM drizzle.__drizzle_migrations WHERE created_at = ANY($1::bigint[])) AS "doCadastro"`,
			[cadastroAte15],
		);
		expect(rows).toEqual([{ objetos: "objetos", envios: 0, colunaDoRamo: 0, doCadastro: 0 }]);
	} finally {
		await atual.end();
	}
});

test("recusa uma cópia já migrada além da 0010", async () => {
	const ate11 = await bancosAte(11);
	const migrada = await ate11.criar();
	try {
		await expect(
			prepararParaProducao(migrada, { pasta, uploads: path.join(pasta, "vazia-2") }),
		).rejects.toThrow("esquema inesperado");
	} finally {
		await migrada.end();
		await ate11.apagar();
	}
});
