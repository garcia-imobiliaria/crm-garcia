import jwt from "jsonwebtoken";
import { describe, expect, test } from "vitest";

import { createUserResponse, meResponse, userListResponse, userResponse } from "@crm/shared";
import { buildUser, contaAceita, parsed } from "@crm/testing";

import { como, db, jwtSecret, stack } from "../support/stack";

import type { Perfil } from "@crm/shared";

describe("usuários", () => {
	test("somente administrador convida usuários e valida dados", async () => {
		const dados = buildUser("gerente");
		for (const perfil of ["gerente", "corretor", "financeiro"] as const)
			expect((await como(perfil).post("/api/usuarios", dados)).status).toBe(403);

		const novo = await como("administrador").post("/api/usuarios", dados);
		expect(novo.status).toBe(201);
		parsed(novo, createUserResponse);
		expect(novo.text).not.toContain("senha_hash");

		const duplicado = await como("administrador").post("/api/usuarios", {
			...dados,
			email: dados.email.toUpperCase(),
		});
		expect(duplicado.status).toBe(409);
		const perfilInvalido = await como("administrador").post("/api/usuarios", {
			...dados,
			email: buildUser("gerente").email,
			perfil: "root",
		});
		expect(perfilInvalido.status).toBe(400);

		const senhaErrada = await stack
			.anonymous()
			.post("/api/login", { email: dados.email, senha: "incorreta" });
		expect(senhaErrada.status).toBe(401);
	});
});

/**
 * Cria uma conta pelo convite do administrador semeado e uma sessão para ela. O token é assinado aqui, como o
 * login faria, para não gastar as tentativas do limitador de login, que é por IP e compartilhado
 * por todos os arquivos.
 *
 * @param perfil - Perfil da conta.
 *
 * @returns O id, os dados de criação e a sessão da conta.
 */
async function contaNova(perfil: Perfil) {
	const dados = buildUser(perfil);
	const criado = await contaAceita(stack, como("administrador"), dados);
	// Criar a senha pelo convite conta como uma troca de senha: a versão da sessão passa a 1.
	const token = jwt.sign({ id: criado.id, perfil, versao_sessao: 1 }, jwtSecret, {
		expiresIn: "1h",
	});
	return { id: criado.id, dados, sessao: stack.withToken(token) };
}

/**
 * Tenta um login como um cliente próprio atrás do proxy, para não gastar o limite de login que os
 * outros arquivos dividem (`login-limit.test.ts`).
 *
 * @param credenciais - E-mail e senha.
 * @param credenciais.email - E-mail da conta.
 * @param credenciais.senha - Senha da conta.
 *
 * @returns A resposta do painel.
 */
function tentarLogin(credenciais: { email: string; senha: string }) {
	return stack.anonymous().request("POST", "/api/login", {
		body: credenciais,
		headers: { "X-Forwarded-For": "198.51.100.95" },
	});
}

/**
 * Corpo de edição a partir dos dados de criação.
 *
 * @param dados - Dados da conta.
 * @param mudancas - Campos que mudam.
 *
 * @returns O corpo do PUT.
 */
function edicao(
	dados: { nome: string; perfil?: Perfil },
	mudancas: Partial<{ nome: string; perfil: Perfil; ativo: boolean }> = {},
) {
	return { nome: dados.nome, perfil: dados.perfil ?? "corretor", ativo: true, ...mudancas };
}

describe("gestão de usuários", () => {
	test("somente administrador lista os usuários, sem a senha", async () => {
		const { dados } = await contaNova("corretor");
		for (const perfil of ["gerente", "corretor", "marketing", "financeiro"] as const)
			expect((await como(perfil).get("/api/usuarios")).status).toBe(403);
		expect((await stack.anonymous().get("/api/usuarios")).status).toBe(401);

		const resposta = await como("administrador").get("/api/usuarios");
		expect(resposta.status).toBe(200);
		const lista = parsed(resposta, userListResponse).dados;
		expect(lista).toContainEqual(
			expect.objectContaining({
				email: dados.email,
				nome: dados.nome,
				perfil: "corretor",
				ativo: true,
			}),
		);
		expect(resposta.text).not.toContain("senha");
		expect(resposta.text).not.toContain("versao_sessao");
	});

	test("administrador altera nome e perfil; o perfil novo vale na sessão aberta", async () => {
		const { id, dados, sessao } = await contaNova("corretor");
		for (const perfil of ["gerente", "corretor", "marketing", "financeiro"] as const)
			expect(
				(await como(perfil).put(`/api/usuarios/${id}`, edicao(dados, { perfil: "gerente" })))
					.status,
			).toBe(403);

		const resposta = await como("administrador").put(
			`/api/usuarios/${id}`,
			edicao(dados, { nome: "Nome Trocado", perfil: "gerente" }),
		);
		expect(resposta.status).toBe(200);
		expect(parsed(resposta, userResponse).dados).toMatchObject({
			id,
			nome: "Nome Trocado",
			perfil: "gerente",
			ativo: true,
		});
		expect(parsed(await sessao.get("/api/me"), meResponse).dados.perfil).toBe("gerente");
	});

	test("recusa dados inválidos e usuário inexistente", async () => {
		const { id, dados } = await contaNova("corretor");
		const admin = como("administrador");
		for (const corpo of [
			edicao(dados, { perfil: "root" as Perfil }),
			edicao(dados, { nome: " " }),
			{ nome: dados.nome, perfil: "corretor" },
			{},
		])
			expect((await admin.put(`/api/usuarios/${id}`, corpo)).status).toBe(400);
		expect((await admin.put(`/api/usuarios/${crypto.randomUUID()}`, edicao(dados))).status).toBe(
			404,
		);
		expect((await admin.put("/api/usuarios/nao-e-id", edicao(dados))).status).toBe(404);
	});

	test("desativar encerra as sessões e impede o login; reativar não revive sessões antigas", async () => {
		const { id, dados, sessao } = await contaNova("corretor");
		const admin = como("administrador");

		const desativado = await admin.put(`/api/usuarios/${id}`, edicao(dados, { ativo: false }));
		expect(desativado.status).toBe(200);
		expect(parsed(desativado, userResponse).dados.ativo).toBe(false);
		expect((await sessao.get("/api/me")).status).toBe(401);
		const login = { email: dados.email, senha: dados.senha };
		expect((await tentarLogin(login)).status).toBe(401);

		expect((await admin.put(`/api/usuarios/${id}`, edicao(dados))).status).toBe(200);
		expect((await sessao.get("/api/me")).status).toBe(401);
		expect((await tentarLogin(login)).status).toBe(200);
	});

	test("administrador não desativa nem rebaixa a própria conta", async () => {
		const { id, dados, sessao } = await contaNova("administrador");
		const proprio = (mudancas: Parameters<typeof edicao>[1]) =>
			sessao.put(`/api/usuarios/${id}`, edicao(dados, mudancas));
		expect((await proprio({ ativo: false })).status).toBe(409);
		expect((await proprio({ perfil: "gerente" })).status).toBe(409);
		expect((await proprio({ nome: "Nome Próprio" })).status).toBe(200);
	});

	test("dois administradores desativando um ao outro ao mesmo tempo: um deles continua ativo", async () => {
		const primeiro = await contaNova("administrador");
		const segundo = await contaNova("administrador");
		const respostas = await Promise.all([
			primeiro.sessao.put(`/api/usuarios/${segundo.id}`, edicao(segundo.dados, { ativo: false })),
			segundo.sessao.put(`/api/usuarios/${primeiro.id}`, edicao(primeiro.dados, { ativo: false })),
		]);
		expect(respostas.map((resposta) => resposta.status).sort()).toEqual([200, 401]);
		const { rows } = await db.query<{ ativos: number }>(
			"SELECT count(*)::int AS ativos FROM usuarios WHERE id = ANY($1) AND ativo",
			[[primeiro.id, segundo.id]],
		);
		expect(rows[0]?.ativos).toBe(1);
	});
});
