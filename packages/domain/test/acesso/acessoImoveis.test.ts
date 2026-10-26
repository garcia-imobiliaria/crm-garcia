import { PgDialect } from "drizzle-orm/pg-core";
import { expect, test } from "vitest";

import { imovelVisivel } from "../../src/acesso/acessoImoveis";

import type { Usuario } from "../../src/comum/tipos";

const usuario = (perfil: Usuario["perfil"]): Usuario => ({
	id: "00000000-0000-4000-8000-000000000002",
	nome: "Teste",
	email: "teste@teste.example",
	perfil,
});

test("só o corretor tem os imóveis restringidos", () => {
	for (const perfil of ["administrador", "gerente", "marketing", "financeiro"] as const)
		expect(imovelVisivel(usuario(perfil)), perfil).toBeUndefined();
});

test("o corretor vê os imóveis que criou e os visíveis aos corretores", () => {
	const condicao = imovelVisivel(usuario("corretor"));
	if (!condicao) throw new Error("O corretor precisa de condição.");
	const { sql, params } = new PgDialect().sqlToQuery(condicao);
	expect(sql).toBe('("imoveis"."criado_por" = $1 or "imoveis"."visivel_corretores" = $2)');
	expect(params).toEqual([usuario("corretor").id, true]);
});
