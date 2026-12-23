import { createHash } from "node:crypto";

import { describe, expect, test } from "vitest";

import { messageResponse } from "@crm/shared";
import { buildUser, latestMessageTo, parsed } from "@crm/testing";

import { baseUrl, db, novaConta, stack } from "../support/stack";

describe("recuperação de senha", () => {
	// A falha de envio e o 503 sem SMTP ficam em integration/internal.test.ts (precisam de spies).
	test("recuperação por e-mail: uso único, expiração, falha de envio e revogação de sessões", async () => {
		const conta = await novaConta("gerente");
		const convite = await latestMessageTo(conta.email);
		const anonimo = stack.anonymous();

		const inexistente = await anonimo.post("/api/esqueci-senha", {
			email: buildUser("gerente").email,
		});
		const existente = await anonimo.post("/api/esqueci-senha", { email: conta.email });
		expect(existente.status).toBe(inexistente.status);
		expect(existente.json).toEqual(inexistente.json);
		parsed(existente, messageResponse);

		const email = await latestMessageTo(conta.email, { after: convite.ID });
		const token = /token=([A-Za-z0-9_-]+)/.exec(`${email.Text}\n${email.HTML}`)?.[1];
		expect(token).toBeDefined();
		// O link leva ao painel desta pilha, não a um endereço herdado de um .env local.
		expect(email.Text).toContain(`${baseUrl}/redefinir-senha#token=${token ?? ""}`);
		const { rows } = await db.query<{ token_hash: string }>(
			"SELECT token_hash FROM usuario_recuperacoes WHERE usuario_id = $1",
			[conta.id],
		);
		expect(rows[0]?.token_hash).not.toBe(token);
		expect(rows[0]?.token_hash).toBe(
			createHash("sha256")
				.update(token ?? "")
				.digest("hex"),
		);

		expect((await anonimo.post("/api/redefinir-senha", { token, senha: "curta" })).status).toBe(
			400,
		);
		const novaSenha = "Nova-senha-teste-123";
		const tentativas = await Promise.all(
			[1, 2].map(() => anonimo.post("/api/redefinir-senha", { token, senha: novaSenha })),
		);
		expect(tentativas.map((resposta) => resposta.status).sort()).toEqual([200, 400]);

		expect((await conta.sessao.get("/api/me")).status).toBe(401);
		expect(
			(await anonimo.post("/api/login", { email: conta.email, senha: conta.senha })).status,
		).toBe(401);
		const novo = await stack.login(conta.email, novaSenha);
		expect((await novo.get("/api/me")).status).toBe(200);

		await anonimo.post("/api/esqueci-senha", { email: conta.email });
		await db.query(
			"UPDATE usuario_recuperacoes SET expira_em = now() - interval '1 second' WHERE usuario_id = $1",
			[conta.id],
		);
		const segundo = await latestMessageTo(conta.email, { after: email.ID });
		const expirado = /token=([A-Za-z0-9_-]+)/.exec(`${segundo.Text}\n${segundo.HTML}`)?.[1];
		const resposta = await anonimo.post("/api/redefinir-senha", {
			token: expirado,
			senha: novaSenha,
		});
		expect(resposta.status).toBe(400);
	});
});
