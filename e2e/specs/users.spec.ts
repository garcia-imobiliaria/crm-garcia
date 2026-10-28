import { buildUser } from "@crm/testing";

import { entrar, expect, sair, test } from "../fixtures";

test("administrador cadastra um usuário e ele entra com o menu do seu perfil", async ({ page }) => {
	const usuario = buildUser("corretor");
	await entrar(page, "administrador");
	await page.goto("/usuarios/novo");
	await page.getByLabel("Nome", { exact: true }).fill(usuario.nome);
	await page.getByLabel("E-mail").fill(usuario.email);
	await page.getByLabel("Senha inicial").fill(usuario.senha);
	await page.getByLabel("Perfil").selectOption("Corretor");
	await page.getByRole("button", { name: "Cadastrar usuário" }).click();
	await expect(page.getByText("Usuário cadastrado.")).toBeVisible();

	await sair(page);
	await page.getByPlaceholder("E-mail").fill(usuario.email);
	await page.getByLabel("Senha", { exact: true }).fill(usuario.senha);
	await page.getByRole("button", { name: "ENTRAR" }).click();
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await expect(menu.getByRole("link", { name: "Contatos" })).toBeVisible();
	await expect(menu.getByRole("link", { name: "Arquivo" })).toBeVisible();
	await expect(menu.getByRole("link", { name: "Grupo OLX" })).toBeHidden();
	await expect(menu.getByRole("link", { name: /^Administrador/ })).toBeHidden();
});

test("usuário de marketing vê só imóveis no menu", async ({ page, api }) => {
	const usuario = buildUser("marketing");
	const admin = await api.como("administrador");
	expect((await admin.post("/api/usuarios", usuario)).status).toBe(201);
	await page.goto("/login");
	await page.getByPlaceholder("E-mail").fill(usuario.email);
	await page.getByLabel("Senha", { exact: true }).fill(usuario.senha);
	await page.getByRole("button", { name: "ENTRAR" }).click();
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await expect(menu.getByRole("link", { name: "Imóveis" })).toBeVisible();
	await expect(menu.getByRole("link")).toHaveCount(1);
});

test("só o administrador acessa o cadastro de usuários", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/usuarios/novo");
	// Sem acesso: a página restrita não aparece e a pessoa cai na listagem de imóveis.
	await expect.poll(() => new URL(page.url()).pathname).toBe("/");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
});
