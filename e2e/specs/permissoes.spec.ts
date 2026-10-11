import { entrar, expect, test } from "../fixtures";

test("marketing não vê cadastro, contatos nem gestão", async ({ page }) => {
	await entrar(page, "marketing");
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await expect(menu.getByRole("link", { name: "Imóveis" })).toBeVisible();
	await expect(menu.getByRole("link", { name: "Contatos" })).toHaveCount(0);
	await expect(page.getByRole("link", { name: /Novo imóvel/ })).toHaveCount(0);
});

test("rota de gestão redireciona quem não tem permissão", async ({ page }) => {
	await entrar(page, "marketing");
	await page.goto("/solicitacoes-edicao");
	// Sem acesso: a página restrita não aparece e a pessoa cai na listagem de imóveis.
	await expect.poll(() => new URL(page.url()).pathname).toBe("/");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
});

test("administrador vê gestão e a integração com o Grupo OLX", async ({ page }) => {
	await entrar(page, "administrador");
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await expect(menu.getByRole("link", { name: "Contatos" })).toBeVisible();
	await expect(menu.getByRole("link", { name: "Grupo OLX" })).toBeVisible();
});
