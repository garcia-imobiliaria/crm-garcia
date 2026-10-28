import { emailTeste } from "@crm/testing";

import { entrarPelaInterface, expect, test } from "../fixtures";

test("sem sessão, o painel redireciona para o login", async ({ page }) => {
	await page.goto("/");
	await expect(page).toHaveURL(/\/login$/);
	await expect(page.getByRole("heading", { name: "Acesse sua conta" })).toBeVisible();
});

test("credenciais inválidas mostram o erro e não entram", async ({ page }) => {
	await page.goto("/login");
	await page.getByPlaceholder("E-mail").fill(emailTeste("corretor"));
	await page.getByLabel("Senha", { exact: true }).fill("senha-errada");
	await page.getByRole("button", { name: "ENTRAR" }).click();
	await expect(
		page.getByRole("alert").filter({ hasText: "E-mail ou senha incorretos." }),
	).toBeVisible();
	await expect(page).toHaveURL(/\/login$/);
});

test("entra e sai do painel @smoke", async ({ page }) => {
	await entrarPelaInterface(page, "administrador");
	await page.getByRole("button", { name: "Sair" }).click();
	await expect(page).toHaveURL(/\/login$/);
	await page.goto("/");
	await expect(page).toHaveURL(/\/login$/);
});
