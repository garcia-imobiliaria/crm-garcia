import assert from "node:assert/strict";

import { test } from "vitest";

import { lerAdministradorInicial } from "../../src/usuarios/administradorInicial";

const ambiente = {
	ADMIN_NOME: "Maria Garcia",
	ADMIN_EMAIL: "maria@garciaimoveis.com.br",
	ADMIN_SENHA: "senha-segura-1",
};

test("lê nome, e-mail e senha do ambiente como administrador", () => {
	assert.deepEqual(lerAdministradorInicial(ambiente), {
		nome: "Maria Garcia",
		email: "maria@garciaimoveis.com.br",
		senha: "senha-segura-1",
		perfil: "administrador",
	});
});

test("informa quais variáveis faltam ou estão vazias", () => {
	assert.throws(
		() => lerAdministradorInicial({ ADMIN_EMAIL: "", ADMIN_SENHA: "senha-segura-1" }),
		/ADMIN_NOME.*ADMIN_EMAIL|ADMIN_EMAIL.*ADMIN_NOME/,
	);
});

test("rejeita credenciais inválidas com a mensagem da validação", () => {
	assert.throws(
		() => lerAdministradorInicial({ ...ambiente, ADMIN_SENHA: "curta" }),
		/pelo menos 8 caracteres/,
	);
	assert.throws(() => lerAdministradorInicial({ ...ambiente, ADMIN_EMAIL: "x" }), /e-mail válido/);
});
