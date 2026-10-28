import jwt from "jsonwebtoken";
import { describe, expect, test } from "vitest";

import { failureEnvelope, loginResponse, meResponse, propertyCreatedResponse } from "@crm/shared";
import { buildProperty, emailTeste, parsed, SENHA_TESTE } from "@crm/testing";

import { como, db, idDe, jwtSecret, novaConta, stack } from "../support/stack";

describe("sessão", () => {
	test("exige sessão, verifica expiração e estado atual do usuário", async () => {
		const anonimo = stack.anonymous();
		expect((await anonimo.get("/api/imoveis")).status).toBe(401);
		expect((await anonimo.post("/api/imoveis", buildProperty())).status).toBe(401);
		expect((await anonimo.post("/api/usuarios", {})).status).toBe(401);

		const conta = await novaConta("corretor");
		const expirado = stack.withToken(jwt.sign({ id: conta.id }, jwtSecret, { expiresIn: -1 }));
		expect((await expirado.get("/api/me")).status).toBe(401);

		await db.query("UPDATE usuarios SET ativo = FALSE WHERE id = $1", [conta.id]);
		expect((await conta.sessao.get("/api/imoveis")).status).toBe(401);
		await db.query("UPDATE usuarios SET ativo = TRUE WHERE id = $1", [conta.id]);
		expect((await conta.sessao.get("/api/me")).status).toBe(200);

		await db.query("UPDATE usuarios SET perfil = 'financeiro' WHERE id = $1", [conta.id]);
		expect((await conta.sessao.post("/api/imoveis", buildProperty())).status).toBe(403);
		await db.query("UPDATE usuarios SET perfil = 'corretor' WHERE id = $1", [conta.id]);
		const criado = await conta.sessao.post("/api/imoveis", buildProperty());
		expect(criado.status).toBe(201);
		parsed(criado, propertyCreatedResponse);
	});

	test("rejeita escrita de outra origem (CSRF)", async () => {
		const resposta = await como("corretor").request("POST", "/api/imoveis", {
			body: buildProperty(),
			headers: { Origin: "https://outra.example" },
		});
		expect(resposta.status).toBe(403);
		parsed(resposta, failureEnvelope);
	});
});

describe("login", () => {
	// O caso sem LOGIN_TERMOS_URL configurado fica em integration/internal.test.ts (muda o ambiente).
	test("login sem checkbox autentica e não fabrica aceite jurídico", async () => {
		const credenciais = { email: emailTeste("corretor"), senha: SENHA_TESTE };
		for (const aceite of [
			{},
			{ aceite_legal: false },
			{ aceite_legal: "true" },
			{ aceite_legal: true, versao_legal: "antiga" },
		]) {
			const resposta = await stack.anonymous().post("/api/login", { ...credenciais, ...aceite });
			expect(resposta.status).toBe(200);
			parsed(resposta, loginResponse);
		}
		const resposta = await stack
			.anonymous()
			.post("/api/login", { email: ` ${credenciais.email.toUpperCase()} `, senha: SENHA_TESTE });
		expect(resposta.status).toBe(200);
		// O token só viaja no cookie HttpOnly, nunca no corpo.
		expect(resposta.text).not.toContain("token");
		const cookie = resposta.headers.getSetCookie().join("\n");
		expect(cookie).toMatch(/HttpOnly/i);
		expect(cookie).toMatch(/SameSite=strict/i);
		const token = /crm_sessao=([^;]+)/.exec(cookie)?.[1];
		expect(jwt.verify(token ?? "", jwtSecret)).toMatchObject({ id: await idDe("corretor") });

		const { rows } = await db.query<{ n: number }>(
			"SELECT count(*)::int AS n FROM usuario_aceites a JOIN usuarios u ON u.id = a.usuario_id WHERE u.email = $1",
			[credenciais.email],
		);
		expect(rows[0]?.n).toBe(0);
	});

	test("a sessão devolve o usuário logado e o logout encerra o cookie", async () => {
		const conta = await novaConta("gerente");
		const atual = await conta.sessao.get("/api/me");
		expect(parsed(atual, meResponse).dados.perfil).toBe("gerente");
		const saida = await conta.sessao.post("/api/logout");
		expect(saida.status).toBe(200);
		expect(saida.headers.getSetCookie().join("\n")).toMatch(/crm_sessao=;|Max-Age=0|Expires=/i);
	});
});
