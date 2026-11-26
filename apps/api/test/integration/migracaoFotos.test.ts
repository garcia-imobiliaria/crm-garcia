// A migração das fotos para objetos (0012_fotos_em_objetos): um banco parado na 0011 recebe
// fotos nos formatos antigos e depois as migrações restantes.
import { randomBytes } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { Pool } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

import { migrar, opcoesPool, PASTA_MIGRACOES } from "@crm/database";

const servidor = new Pool({ ...opcoesPool(process.env), max: 1 });
let pastaAte0011 = "";
const bancos: string[] = [];

beforeAll(async () => {
	pastaAte0011 = await mkdtemp(path.join(os.tmpdir(), "crm-migracoes-"));
	await cp(PASTA_MIGRACOES, pastaAte0011, { recursive: true });
	const arquivoJournal = path.join(pastaAte0011, "meta", "_journal.json");
	const journal = JSON.parse(await readFile(arquivoJournal, "utf8")) as {
		entries: { idx: number }[];
	};
	journal.entries = journal.entries.filter((entrada) => entrada.idx <= 11);
	await writeFile(arquivoJournal, JSON.stringify(journal));
});

afterAll(async () => {
	for (const nome of bancos) await servidor.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
	await servidor.end();
	await rm(pastaAte0011, { recursive: true, force: true });
});

/**
 * Banco novo com as migrações até a 0011.
 *
 * @returns O pool do banco.
 */
async function bancoNa0011() {
	const nome = `crm_teste_${randomBytes(8).toString("hex")}`;
	await servidor.query(`CREATE DATABASE ${nome}`);
	bancos.push(nome);
	const pool = new Pool({ ...opcoesPool(process.env, nome), max: 1 });
	await migrar(pool, pastaAte0011);
	return pool;
}

/**
 * Usuário, imóvel e evento do Arquivo com as fotos no JSON.
 *
 * @param pool - Banco na 0011.
 * @param fotos - Fotos da galeria (URLs).
 * @param fotosEvento - Fotos guardadas no JSON do evento.
 *
 * @returns Os ids do imóvel e do evento.
 */
async function preencher(pool: Pool, fotos: string[], fotosEvento: unknown[]) {
	const {
		rows: [usuario],
	} = await pool.query<{ id: string }>(
		"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ('Teste', $1, 'x', 'administrador') RETURNING id",
		[`${randomBytes(4).toString("hex")}@teste.example`],
	);
	const {
		rows: [imovel],
	} = await pool.query<{ id: string }>(
		"INSERT INTO imoveis (titulo, tipo_imovel, finalidade, criado_por, codigo_referencia) VALUES ('Casa', 'casa', 'venda', $1, 'IMV-1') RETURNING id",
		[usuario?.id],
	);
	for (const [ordem, url] of fotos.entries())
		await pool.query(
			"INSERT INTO imovel_fotos (imovel_id, url, ordem, is_capa) VALUES ($1, $2, $3, $4)",
			[imovel?.id, url, ordem, ordem === 0],
		);
	const {
		rows: [evento],
	} = await pool.query<{ id: string }>(
		"INSERT INTO arquivo_eventos (dados, data_evento, origem, criado_por) VALUES ($1, '2026-01-10', 'externo', $2) RETURNING id",
		[JSON.stringify({ titulo: "Casa", fotos: fotosEvento }), usuario?.id],
	);
	return { imovelId: imovel?.id, eventoId: evento?.id };
}

test("links das galerias e fotos do Arquivo, nos três formatos antigos, viram linhas", async () => {
	const pool = await bancoNa0011();
	try {
		const { imovelId, eventoId } = await preencher(
			pool,
			["https://cdn.example/1.jpg", "https://cdn.example/2.jpg"],
			[
				"https://cdn.example/a.jpg",
				{ url: "https://cdn.example/b.jpg", titulo: "Sala" },
				{ url: "https://cdn.example/c.jpg", is_capa: true },
				{ url: "" },
			],
		);
		await migrar(pool);

		const { rows: galeria } = await pool.query(
			"SELECT link, objeto_id, url FROM imovel_fotos WHERE imovel_id = $1 ORDER BY ordem",
			[imovelId],
		);
		expect(galeria).toEqual([
			{ link: "https://cdn.example/1.jpg", objeto_id: null, url: "https://cdn.example/1.jpg" },
			{ link: "https://cdn.example/2.jpg", objeto_id: null, url: "https://cdn.example/2.jpg" },
		]);
		const { rows: arquivadas } = await pool.query(
			"SELECT url, titulo, ordem, is_capa FROM arquivo_fotos WHERE evento_id = $1 ORDER BY ordem",
			[eventoId],
		);
		expect(arquivadas).toEqual([
			{ url: "https://cdn.example/a.jpg", titulo: null, ordem: 0, is_capa: false },
			{ url: "https://cdn.example/b.jpg", titulo: "Sala", ordem: 1, is_capa: false },
			{ url: "https://cdn.example/c.jpg", titulo: null, ordem: 2, is_capa: true },
		]);
		const { rows: eventos } = await pool.query<{ dados: Record<string, unknown> }>(
			"SELECT dados FROM arquivo_eventos WHERE id = $1",
			[eventoId],
		);
		expect(eventos[0]?.dados).toEqual({ titulo: "Casa" });

		await expect(
			pool.query("UPDATE arquivo_fotos SET titulo = 'Outro' WHERE evento_id = $1", [eventoId]),
		).rejects.toThrow("não podem ser alteradas");
		await expect(
			pool.query("DELETE FROM arquivo_fotos WHERE evento_id = $1", [eventoId]),
		).rejects.toThrow("não podem ser alteradas");
		await expect(
			pool.query("UPDATE arquivo_eventos SET dados = dados || '{\"fotos\": []}' WHERE id = $1", [
				eventoId,
			]),
		).rejects.toThrow();
		await expect(
			pool.query("INSERT INTO imovel_fotos (imovel_id, ordem) VALUES ($1, 5)", [imovelId]),
		).rejects.toThrow("imovel_fotos_origem_check");
		await pool.query("DELETE FROM arquivo_eventos WHERE id = $1", [eventoId]);
		const { rows: restantes } = await pool.query(
			"SELECT 1 FROM arquivo_fotos WHERE evento_id = $1",
			[eventoId],
		);
		expect(restantes).toHaveLength(0);
	} finally {
		await pool.end();
	}
});

test("banco com fotos na pasta de uploads é recusado, com o caminho para recriá-lo", async () => {
	for (const [galeria, evento] of [
		[["/api/arquivos/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg"], []],
		[[], [{ url: "/api/arquivos/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.png" }]],
	] as const) {
		const pool = await bancoNa0011();
		try {
			await preencher(pool, [...galeria], [...evento]);
			await expect(migrar(pool)).rejects.toThrow(/pasta de uploads.*db:migrate.*db:seed/s);
			const { rows } = await pool.query(
				"SELECT to_regclass('arquivo_fotos') IS NOT NULL AS existe",
			);
			expect(rows[0]).toEqual({ existe: true });
			const { rows: links } = await pool.query(
				"SELECT count(*)::int AS total FROM imovel_fotos WHERE link IS NOT NULL",
			);
			expect(links[0]).toEqual({ total: 0 });
		} finally {
			await pool.end();
		}
	}
});
