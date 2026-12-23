import { capturar, entrar, expect, test } from "./apoio";

test("menu lateral: recolher para ícones no computador, gaveta no celular", async ({ page }) => {
	await entrar(page, "gerente");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
	const aviso = page.getByRole("button", { name: "Fechar aviso" });
	if (await aviso.count()) await aviso.click();
	await capturar(page, "menu");

	const recolher = page.getByRole("button", { name: "Recolher menu lateral" });
	if (await recolher.isVisible()) {
		await recolher.click();
		await page
			.getByRole("navigation", { name: "Navegação principal" })
			.getByRole("link", { name: "Contatos" })
			.hover();
		await expect(page.getByRole("tooltip", { name: "Contatos" })).toBeVisible();
		await capturar(page, "menu recolhido");
		await page.getByRole("button", { name: "Expandir menu lateral" }).click();
	}

	const abrir = page.getByRole("button", { name: "Abrir menu" });
	if (await abrir.isVisible()) {
		await abrir.click();
		await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
		await capturar(page, "gaveta do menu");
	}
});
