import { PgDialect } from "drizzle-orm/pg-core";
import { expect, test } from "vitest";

import { contatoVisivel } from "../../src/acesso/acessoContatos";

import type { Usuario } from "../../src/comum/tipos";

const usuario = (perfil: Usuario["perfil"]): Usuario => ({
	id: "00000000-0000-4000-8000-000000000001",
	nome: "Teste",
	email: "teste@teste.example",
	perfil,
});

test("a gestão vê todos os contatos: sem condição", () => {
	expect(contatoVisivel(usuario("gerente"))).toBeUndefined();
	expect(contatoVisivel(usuario("administrador"))).toBeUndefined();
});

test("o corretor vê os que criou, os compartilhados sem bloqueio e os privados liberados", () => {
	const condicao = contatoVisivel(usuario("corretor"));
	if (!condicao) throw new Error("O corretor precisa de condição.");
	const { sql, params } = new PgDialect().sqlToQuery(condicao);
	expect(sql).toBe(
		'("contatos"."criado_por" = $1 or (not ($2 = ANY("contatos"."bloqueados")) and (not "contatos"."privado" or $3 = ANY("contatos"."acesso_usuarios"))))',
	);
	expect(params).toEqual(Array.from({ length: 3 }, () => usuario("corretor").id));
});
