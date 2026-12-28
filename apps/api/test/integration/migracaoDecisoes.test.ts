// A migração 0021 marca como vistas as decisões tomadas antes de existir o aviso de decisão nova.
import fs from "node:fs";
import path from "node:path";

import { Pool } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

import { criarBancoDescartavel, opcoesPool, PASTA_MIGRACOES } from "@crm/database";
import { presente } from "@crm/testing";

import type { BancoDescartavel } from "@crm/database";

let banco: BancoDescartavel | undefined;
let pool: Pool;

beforeAll(async () => {
	banco = await criarBancoDescartavel(process.env);
	pool = new Pool({ ...opcoesPool(process.env, banco.nome), max: 1 });
});

afterAll(async () => {
	await pool.end();
	await banco?.apagar();
});

test("decisões antigas ficam vistas na data da decisão; as pendentes continuam sem marca", async () => {
	const { rows } = await pool.query<{ id: string }>(
		"INSERT INTO usuarios (nome, email, senha_hash) VALUES ('Exemplo', 'exemplo@example.com', 'hash') RETURNING id",
	);
	const usuario = presente(rows[0], "usuário").id;
	const decidido = "2026-12-20T12:00:00.000Z";
	for (const status of ["pendente", "aprovada", "negada"]) {
		const revisao = status === "pendente" ? [null, null] : [usuario, decidido];
		await pool.query(
			"INSERT INTO solicitacoes_edicao (titulo_imovel, solicitado_por, alteracoes, base, status, revisado_por, revisado_em) VALUES ('Casa', $1, '{}', '{}', $2, $3, $4)",
			[usuario, status, ...revisao],
		);
		await pool.query(
			"INSERT INTO solicitacoes_exclusao (titulo_imovel, solicitado_por, status, revisado_por, revisado_em) VALUES ('Casa', $1, $2, $3, $4)",
			[usuario, status, ...revisao],
		);
	}

	const sql = fs.readFileSync(
		path.join(PASTA_MIGRACOES, "0021_decisoes_antigas_vistas.sql"),
		"utf8",
	);
	for (const comando of sql.split("--> statement-breakpoint")) await pool.query(comando);

	for (const tabela of ["solicitacoes_edicao", "solicitacoes_exclusao"]) {
		const { rows: pedidos } = await pool.query<{
			status: string;
			visto_em: Date | null;
			motivo_recusa: string | null;
		}>(`SELECT status, visto_em, motivo_recusa FROM ${tabela} ORDER BY status`);
		expect(pedidos).toEqual([
			{ status: "aprovada", visto_em: new Date(decidido), motivo_recusa: null },
			{ status: "negada", visto_em: new Date(decidido), motivo_recusa: null },
			{ status: "pendente", visto_em: null, motivo_recusa: null },
		]);
	}
});
