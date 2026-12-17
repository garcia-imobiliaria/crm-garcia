import { expect, test } from "vitest";

import { ErroPermissao, exigirPerfil } from "../../src/acesso/perfis";
import { ErroDominio } from "../../src/comum/erros";

import type { Usuario } from "../../src/comum/tipos";

const usuario = (perfil: Usuario["perfil"]): Usuario => ({
	id: "00000000-0000-4000-8000-000000000003",
	nome: "Teste",
	email: "teste@teste.example",
	perfil,
});

test("aceita um perfil da lista", () => {
	expect(() => exigirPerfil(usuario("gerente"), "administrador", "gerente")).not.toThrow();
});

test("recusa um perfil fora da lista com 403 e a mensagem de permissão", () => {
	let recusa: unknown;
	try {
		exigirPerfil(usuario("corretor"), "administrador", "gerente");
	} catch (erro) {
		recusa = erro;
	}
	expect(recusa).toBeInstanceOf(ErroPermissao);
	expect(recusa).toBeInstanceOf(ErroDominio);
	expect(recusa).toMatchObject({
		status: 403,
		message: "Seu perfil não tem permissão para esta operação.",
	});
});
