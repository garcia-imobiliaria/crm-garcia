import { describe, expect, test } from "vitest";

import { createUserResponse } from "@crm/shared";
import { buildUser, parsed } from "@crm/testing";

import { como, stack } from "../support/stack";

describe("usuários", () => {
	test("somente administrador cadastra usuários e valida dados", async () => {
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
