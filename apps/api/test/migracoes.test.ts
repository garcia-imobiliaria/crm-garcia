import assert from "node:assert/strict";

import { test } from "vitest";

import { migracoesDesconhecidas } from "../src/db/migracoes";

test("um banco com o mesmo histórico do repositório não tem migrações desconhecidas", () => {
	assert.deepEqual(
		migracoesDesconhecidas(
			["004_acesso_e_exclusoes.sql", "013_contatos_arquivo.sql"],
			["004_acesso_e_exclusoes.sql", "013_contatos_arquivo.sql", "014_fonte_unica_imovel.sql"],
		),
		[],
	);
});

test("migrações aplicadas que não existem no repositório indicam outro histórico", () => {
	assert.deepEqual(
		migracoesDesconhecidas(
			["013_contatos_arquivo.sql", "018_contratos_base.sql", "014_documentos_contatos.sql"],
			["013_contatos_arquivo.sql", "014_fonte_unica_imovel.sql"],
		),
		["014_documentos_contatos.sql", "018_contratos_base.sql"],
	);
});
