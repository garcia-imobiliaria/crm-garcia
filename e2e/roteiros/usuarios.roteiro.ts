import { buildUser } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

test("usuários: o administrador troca o perfil e desativa uma conta", async ({ page, api }) => {
	const usuario = buildUser("corretor");
	expect((await (await api.como("administrador")).post("/api/usuarios", usuario)).status).toBe(201);
	await entrar(page, "administrador");
	await page.goto("/administracao");
	await page.getByRole("link", { name: /Usuários/ }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible();
	await capturar(page, "lista de usuários");

	await page.getByRole("link", { name: `Editar ${usuario.nome}`, exact: true }).click();
	await page.getByLabel("Perfil").selectOption("Gerente");
	await page.getByLabel("Conta ativa").uncheck();
	await page.getByRole("button", { name: "Salvar alterações" }).click();
	await expect(page.getByRole("status")).toHaveText("Alterações salvas.");
	await capturar(page, "conta desativada");

	await page.getByRole("link", { name: "Voltar para usuários" }).click();
	await expect(page.getByRole("row").filter({ hasText: usuario.email })).toContainText("Inativo");
	await capturar(page, "lista com a conta inativa");
});
