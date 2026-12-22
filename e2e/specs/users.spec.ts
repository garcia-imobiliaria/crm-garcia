import { userListResponse } from "@crm/shared";
import { buildUser, checked } from "@crm/testing";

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

test("administrador encontra um usuário na lista, troca o perfil e desativa a conta", async ({
	page,
	api,
}) => {
	const usuario = buildUser("corretor");
	const admin = await api.como("administrador");
	expect((await admin.post("/api/usuarios", usuario)).status).toBe(201);

	await entrar(page, "administrador");
	await page.goto("/administracao");
	await page.getByRole("link", { name: /Usuários/ }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible();
	const linha = page.getByRole("row").filter({ hasText: usuario.email });
	await expect(linha).toContainText("Corretor");
	await expect(linha).toContainText("Ativo");

	await linha.getByRole("link", { name: `Editar ${usuario.nome}`, exact: true }).click();
	await expect(page.getByRole("heading", { level: 1, name: usuario.nome })).toBeVisible();
	await page.getByLabel("Perfil").selectOption("Gerente");
	await page.getByLabel("Conta ativa").uncheck();
	await page.getByRole("button", { name: "Salvar alterações" }).click();
	await expect(page.getByRole("status")).toHaveText("Alterações salvas.");

	await page.getByRole("link", { name: "Voltar para usuários" }).click();
	const atualizada = page.getByRole("row").filter({ hasText: usuario.email });
	await expect(atualizada).toContainText("Gerente");
	await expect(atualizada).toContainText("Inativo");
	const lista = checked(await admin.get("/api/usuarios"), 200, userListResponse).dados;
	expect(lista.find((conta) => conta.email === usuario.email)).toMatchObject({
		perfil: "gerente",
		ativo: false,
	});
});

test("o administrador não desativa nem rebaixa a própria conta pela tela", async ({ page }) => {
	await entrar(page, "administrador");
	await page.goto("/usuarios");
	await page.getByRole("link", { name: /\(você\)$/ }).click();
	await expect(page.getByLabel("Perfil")).toBeDisabled();
	await expect(page.getByLabel("Conta ativa")).toBeDisabled();
	await expect(
		page.getByText("Você não pode desativar nem trocar o perfil da sua própria conta."),
	).toBeVisible();
});
