import { buildUser, latestMessageTo } from "@crm/testing";

import { expect, test } from "../fixtures";

test("recuperação de senha: o link do e-mail define uma nova senha e permite entrar", async ({
	page,
	api,
}) => {
	const usuario = buildUser("corretor");
	const admin = await api.como("administrador");
	expect((await admin.post("/api/usuarios", usuario)).status).toBe(201);

	await page.goto("/login");
	await page.getByRole("link", { name: "Esqueceu a senha?" }).click();
	await expect(page.getByRole("heading", { name: "Esqueceu sua senha?" })).toBeVisible();
	await page.getByLabel("E-mail").fill(usuario.email);
	await page.getByRole("button", { name: "ENVIAR LINK" }).click();

	const mensagem = await latestMessageTo(usuario.email);
	const token = /#token=([A-Za-z0-9_-]+)/.exec(`${mensagem.Text}\n${mensagem.HTML}`)?.[1];
	expect(token).toBeDefined();

	const novaSenha = "Nova-senha-e2e-123";
	await page.goto(`/redefinir-senha#token=${token ?? ""}`);
	await page.getByLabel("Nova senha", { exact: true }).fill(novaSenha);
	await page.getByLabel("Confirmar nova senha").fill(novaSenha);
	await page.getByRole("button", { name: "SALVAR NOVA SENHA" }).click();
	await expect(page.getByText("Senha alterada. Entre com sua nova senha.")).toBeVisible();

	await page.goto("/login");
	await page.getByPlaceholder("E-mail").fill(usuario.email);
	await page.getByLabel("Senha", { exact: true }).fill(usuario.senha);
	await page.getByRole("button", { name: "ENTRAR" }).click();
	await expect(
		page.getByRole("alert").filter({ hasText: "E-mail ou senha incorretos." }),
	).toBeVisible();

	await page.getByLabel("Senha", { exact: true }).fill(novaSenha);
	await page.getByRole("button", { name: "ENTRAR" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
});

test("um link de recuperação já usado é recusado", async ({ page, api }) => {
	const usuario = buildUser("corretor");
	const admin = await api.como("administrador");
	expect((await admin.post("/api/usuarios", usuario)).status).toBe(201);
	await page.goto("/esqueci-senha");
	await page.getByLabel("E-mail").fill(usuario.email);
	await page.getByRole("button", { name: "ENVIAR LINK" }).click();
	const mensagem = await latestMessageTo(usuario.email);
	const token = /#token=([A-Za-z0-9_-]+)/.exec(`${mensagem.Text}\n${mensagem.HTML}`)?.[1] ?? "";

	for (const tentativa of [1, 2]) {
		// A página reescreve a URL após o uso; sem sair dela, só o hash mudaria e nada recarregaria.
		await page.goto("about:blank");
		await page.goto(`/redefinir-senha#token=${token}`);
		await page.getByLabel("Nova senha", { exact: true }).fill("Outra-senha-e2e-123");
		await page.getByLabel("Confirmar nova senha").fill("Outra-senha-e2e-123");
		await page.getByRole("button", { name: "SALVAR NOVA SENHA" }).click();
		await expect(
			tentativa === 1 ?
				page.getByText("Senha alterada. Entre com sua nova senha.")
			:	page.getByRole("alert").filter({ hasText: /inválido|expirado|utilizado/i }),
		).toBeVisible();
	}
});
