import { describe, expect, test } from "vitest";

import {
	createUserResponse,
	formOptionsResponse,
	messageResponse,
	userListResponse,
	userResponse,
} from "@crm/shared";
import {
	buildUser,
	checked,
	contaAceita,
	latestMessageTo,
	parsed,
	tokenDoEmail,
} from "@crm/testing";

import { baseUrl, como, db, stack } from "../support/stack";

import type { Perfil } from "@crm/shared";

const NAO_ADMINISTRADORES = ["gerente", "corretor", "marketing", "financeiro"] as const;
const SENHA = "Senha-do-convite-123";

/**
 * Convida uma pessoa pelo administrador semeado.
 *
 * @param perfil - Perfil da conta.
 *
 * @returns O id, os dados do convite e o token recebido por e-mail.
 */
async function convidar(perfil: Perfil = "corretor") {
	const { senha: _senha, ...dados } = buildUser(perfil);
	const { dados: criado } = checked(
		await como("administrador").post("/api/usuarios", dados),
		201,
		createUserResponse,
	);
	const email = await latestMessageTo(dados.email);
	return {
		...dados,
		endereco: dados.email,
		id: criado.id,
		criado,
		email,
		token: tokenDoEmail(email),
	};
}

/**
 * Cliente sem sessão atrás do proxy, com um IP próprio para não gastar o limite dos outros testes.
 *
 * @param caminho - Rota do painel.
 * @param body - Corpo do pedido.
 *
 * @returns A resposta do painel.
 */
function anonimo(caminho: string, body: Record<string, unknown>) {
	return stack.anonymous().request("POST", caminho, {
		body,
		headers: { "X-Forwarded-For": "198.51.100.155" },
	});
}

/**
 * A conta como o administrador a vê na lista.
 *
 * @param id - Id da conta.
 *
 * @returns A conta, ou `undefined` se não existe.
 */
async function naLista(id: string) {
	const lista = checked(await como("administrador").get("/api/usuarios"), 200, userListResponse);
	return lista.dados.find((conta) => conta.id === id);
}

describe("convite de usuário", () => {
	test("o convite chega por e-mail, vale 7 dias e a pessoa cria a própria senha", async () => {
		const convite = await convidar("gerente");
		expect(convite.criado.convite_enviado).toBe(true);
		expect(convite.email.Subject).toBe("Seu acesso ao CRM da Garcia");
		expect(convite.email.Text).toContain(`Olá, ${convite.nome.split(" ")[0] ?? ""}!`);
		expect(convite.email.Text).toContain("administrador convidou você");
		expect(convite.email.Text).toContain(`${baseUrl}/convite#token=${convite.token}`);
		expect(await naLista(convite.id)).toMatchObject({ ativo: true, convite_pendente: true });
		const { rows } = await db.query<{ dias: number; senha: string | null }>(
			`SELECT round(extract(epoch FROM r.expira_em - now()) / 86400)::int AS dias, u.senha_hash AS senha
			 FROM usuario_recuperacoes r JOIN usuarios u ON u.id = r.usuario_id WHERE u.id = $1`,
			[convite.id],
		);
		expect(rows).toEqual([{ dias: 7, senha: null }]);

		// Sem senha criada, nenhuma tentativa de login vale.
		for (const senha of ["null", "undefined", SENHA])
			expect((await anonimo("/api/login", { email: convite.endereco, senha })).status).toBe(401);

		expect(
			(await anonimo("/api/redefinir-senha", { token: convite.token, senha: SENHA })).status,
		).toBe(200);
		expect((await naLista(convite.id))?.convite_pendente).toBe(false);
		expect((await anonimo("/api/login", { email: convite.endereco, senha: SENHA })).status).toBe(
			200,
		);
		expect(
			(await anonimo("/api/redefinir-senha", { token: convite.token, senha: SENHA })).status,
		).toBe(400);
	});

	test("a senha enviada no cadastro é ignorada", async () => {
		const dados = buildUser("corretor");
		checked(await como("administrador").post("/api/usuarios", dados), 201, createUserResponse);
		expect((await anonimo("/api/login", { email: dados.email, senha: dados.senha })).status).toBe(
			401,
		);
	});

	test("reenviar troca o link; só o administrador reenvia, e só convite pendente", async () => {
		const convite = await convidar();
		const rota = `/api/usuarios/${convite.id}/convite`;
		for (const perfil of NAO_ADMINISTRADORES)
			expect((await como(perfil).post(rota, {})).status).toBe(403);
		expect((await stack.anonymous().post(rota, {})).status).toBe(401);
		const admin = como("administrador");
		expect((await admin.post(`/api/usuarios/${crypto.randomUUID()}/convite`, {})).status).toBe(404);

		parsed(await admin.post(rota, {}), messageResponse);
		const novo = tokenDoEmail(await latestMessageTo(convite.endereco, { after: convite.email.ID }));
		expect(novo).not.toBe(convite.token);
		expect(
			(await anonimo("/api/redefinir-senha", { token: convite.token, senha: SENHA })).status,
		).toBe(400);
		expect((await anonimo("/api/redefinir-senha", { token: novo, senha: SENHA })).status).toBe(200);
		expect((await admin.post(rota, {})).status).toBe(409);
	});

	test("cancelar apaga a conta que ninguém usou e libera o e-mail; conta em uso não se apaga", async () => {
		const convite = await convidar();
		const rota = `/api/usuarios/${convite.id}/convite`;
		for (const perfil of NAO_ADMINISTRADORES)
			expect((await como(perfil).delete(rota)).status).toBe(403);
		const admin = como("administrador");
		parsed(await admin.delete(rota), messageResponse);
		expect(await naLista(convite.id)).toBeUndefined();
		expect(
			(await anonimo("/api/redefinir-senha", { token: convite.token, senha: SENHA })).status,
		).toBe(400);
		expect((await admin.delete(rota)).status).toBe(404);
		checked(
			await admin.post("/api/usuarios", {
				nome: convite.nome,
				email: convite.endereco,
				perfil: "corretor",
			}),
			201,
			createUserResponse,
		);

		const colega = buildUser("corretor");
		const emUso = await contaAceita(stack, admin, colega);
		expect((await admin.delete(`/api/usuarios/${emUso.id}/convite`)).status).toBe(409);
		expect((await anonimo("/api/login", { email: colega.email, senha: colega.senha })).status).toBe(
			200,
		);
	});

	test("cancelar e aceitar ao mesmo tempo: só um dos dois vale", async () => {
		const convite = await convidar();
		const [cancelado, aceito] = await Promise.all([
			como("administrador").delete(`/api/usuarios/${convite.id}/convite`),
			anonimo("/api/redefinir-senha", { token: convite.token, senha: SENHA }),
		]);
		const conta = await naLista(convite.id);
		if (cancelado.status === 200) {
			expect(aceito.status).toBe(400);
			expect(conta).toBeUndefined();
		} else {
			expect([cancelado.status, aceito.status]).toEqual([409, 200]);
			expect(conta?.convite_pendente).toBe(false);
		}
	});

	test("conta pendente: editável, desativar bloqueia o link, e ninguém a escolhe como responsável", async () => {
		const convite = await convidar();
		const admin = como("administrador");
		const opcoes = checked(await admin.get("/api/opcoes-cadastro"), 200, formOptionsResponse);
		expect(JSON.stringify(opcoes)).not.toContain(convite.id);
		const editar = (ativo: boolean) =>
			admin.put(`/api/usuarios/${convite.id}`, { nome: "Nome Novo", perfil: "gerente", ativo });
		expect(parsed(await editar(false), userResponse).dados).toMatchObject({
			nome: "Nome Novo",
			ativo: false,
			convite_pendente: true,
		});
		expect((await admin.post(`/api/usuarios/${convite.id}/convite`, {})).status).toBe(409);
		const aceitar = () => anonimo("/api/redefinir-senha", { token: convite.token, senha: SENHA });
		expect((await aceitar()).status).toBe(400);
		expect((await editar(true)).status).toBe(200);
		expect((await aceitar()).status).toBe(200);
	});

	test("esqueci minha senha também serve a quem perdeu o convite", async () => {
		const convite = await convidar();
		expect((await anonimo("/api/esqueci-senha", { email: convite.endereco })).status).toBe(200);
		const recuperacao = await latestMessageTo(convite.endereco, { after: convite.email.ID });
		expect(recuperacao.Subject).toContain("Redefinição de senha");
		expect(
			(await anonimo("/api/redefinir-senha", { token: tokenDoEmail(recuperacao), senha: SENHA }))
				.status,
		).toBe(200);
		expect((await naLista(convite.id))?.convite_pendente).toBe(false);
	});
});

describe("link de nova senha pelo administrador", () => {
	test("envia o link comum; a senha atual vale até a pessoa trocar", async () => {
		const colega = buildUser("corretor");
		const conta = await contaAceita(stack, como("administrador"), colega);
		const rota = `/api/usuarios/${conta.id}/nova-senha`;
		for (const perfil of NAO_ADMINISTRADORES)
			expect((await como(perfil).post(rota, {})).status).toBe(403);
		expect((await stack.anonymous().post(rota, {})).status).toBe(401);
		const admin = como("administrador");
		const convite = await latestMessageTo(conta.email);

		const resposta = await admin.post(rota, {});
		parsed(resposta, messageResponse);
		const email = await latestMessageTo(conta.email, { after: convite.ID });
		expect(email.Text).toContain("30 minutos");
		expect(resposta.text).not.toContain(tokenDoEmail(email));
		expect((await anonimo("/api/login", { email: colega.email, senha: colega.senha })).status).toBe(
			200,
		);

		expect((await admin.post(`/api/usuarios/${crypto.randomUUID()}/nova-senha`, {})).status).toBe(
			404,
		);
		const pendente = await convidar();
		expect((await admin.post(`/api/usuarios/${pendente.id}/nova-senha`, {})).status).toBe(409);
	});
});
