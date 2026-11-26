// Documentos e fotos de contatos saem do banco (0014 a 0016): um banco parado na 0013 com
// arquivos em qualquer das quatro tabelas é recusado; vazio, segue com as tabelas novas.
import { afterAll, beforeAll, expect, test } from "vitest";

import { migrar } from "@crm/database";

import { bancosAte, mensagemDoBanco } from "../support/migracoes";

import type { Pool } from "pg";

import type { BancosAntigos } from "../support/migracoes";

let bancos: BancosAntigos | undefined;

beforeAll(async () => {
	bancos = await bancosAte(13);
});

afterAll(async () => {
	await bancos?.apagar();
});

/**
 * Banco novo com as migrações até a 0013.
 *
 * @returns O pool do banco.
 */
async function bancoNa0013() {
	if (!bancos) throw new Error("Bancos não preparados.");
	return bancos.criar();
}

/**
 * Usuário, imóvel, contato e contrato para pendurar os arquivos.
 *
 * @param pool - Banco na 0013.
 *
 * @returns Os ids.
 */
async function base(pool: Pool) {
	const usuario = (
		await pool.query<{ id: string }>(
			"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ('Teste', 'docs@teste.example', 'x', 'administrador') RETURNING id",
		)
	).rows[0]?.id;
	const imovel = (
		await pool.query<{ id: string }>(
			"INSERT INTO imoveis (titulo, tipo_imovel, finalidade, criado_por, codigo_referencia) VALUES ('Casa', 'casa', 'venda', $1, 'IMV-DOC') RETURNING id",
			[usuario],
		)
	).rows[0]?.id;
	const contato = (
		await pool.query<{ id: string }>(
			"INSERT INTO contatos (nome, criado_por) VALUES ('Pessoa', $1) RETURNING id",
			[usuario],
		)
	).rows[0]?.id;
	const contrato = (
		await pool.query<{ id: string }>(
			"INSERT INTO contratos (titulo, dados, imovel_id, criado_por) VALUES ('Contrato', '{}', $1, $2) RETURNING id",
			[imovel, usuario],
		)
	).rows[0]?.id;
	return { usuario, imovel, contato, contrato };
}

const PDF = Buffer.from("%PDF-1.4 teste");

test("arquivo guardado em qualquer das quatro tabelas recusa a migração", async () => {
	const inserir: Record<string, (pool: Pool, ids: Awaited<ReturnType<typeof base>>) => unknown> = {
		imovel_documentos: (pool, ids) =>
			pool.query(
				"INSERT INTO imovel_documentos (imovel_id, tipo, nome, conteudo, criado_por) VALUES ($1, 'outros', 'a.pdf', $2, $3)",
				[ids.imovel, PDF, ids.usuario],
			),
		contato_documentos: (pool, ids) =>
			pool.query(
				"INSERT INTO contato_documentos (contato_id, nome, tipo, mime, conteudo, criado_por) VALUES ($1, 'a.pdf', 'outros', 'application/pdf', $2, $3)",
				[ids.contato, PDF, ids.usuario],
			),
		contato_fotos: (pool, ids) =>
			pool.query(
				"INSERT INTO contato_fotos (contato_id, mime, conteudo) VALUES ($1, 'image/png', $2)",
				[ids.contato, PDF],
			),
		contrato_arquivos: (pool, ids) =>
			pool.query(
				"INSERT INTO contrato_arquivos (contrato_id, versao, nome, mime, conteudo, criado_por) VALUES ($1, 1, 'a.pdf', 'application/pdf', $2, $3)",
				[ids.contrato, PDF, ids.usuario],
			),
	};
	for (const [tabela, gravar] of Object.entries(inserir)) {
		const pool = await bancoNa0013();
		try {
			await gravar(pool, await base(pool));
			await expect(migrar(pool), tabela).rejects.toSatisfy((erro) =>
				new RegExp(`${tabela} guarda arquivos.*db:migrate.*db:seed`, "s").test(
					mensagemDoBanco(erro),
				),
			);
		} finally {
			await pool.end();
		}
	}
});

test("sem arquivos no banco, os documentos passam a apontar para objetos", async () => {
	const pool = await bancoNa0013();
	try {
		await base(pool);
		await migrar(pool);
		const { rows } = await pool.query<{ tabela: string; coluna: string }>(
			`SELECT table_name AS tabela, column_name AS coluna FROM information_schema.columns
			WHERE table_name IN ('imovel_documentos', 'contato_documentos', 'contato_fotos', 'contrato_documentos', 'contrato_arquivos')
			AND column_name IN ('conteudo', 'objeto_id') ORDER BY 1, 2`,
		);
		expect(rows).toEqual([
			{ tabela: "contato_documentos", coluna: "objeto_id" },
			{ tabela: "contato_fotos", coluna: "objeto_id" },
			{ tabela: "contrato_documentos", coluna: "objeto_id" },
			{ tabela: "imovel_documentos", coluna: "objeto_id" },
		]);
	} finally {
		await pool.end();
	}
});
