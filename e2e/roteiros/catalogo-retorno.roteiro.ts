import { capturar, entrar, expect, test } from "./apoio";

test("catálogo: ao voltar de um imóvel, a lista continua onde estava", async ({ page }) => {
	await entrar(page, "gerente");
	const lista = page.getByRole("region", { name: "Imóveis encontrados" });
	const cartoes = lista.getByRole("link");
	await expect(cartoes.first()).toBeVisible();
	await cartoes.last().scrollIntoViewIfNeeded();
	await expect.poll(() => cartoes.count()).toBeGreaterThan(20);
	const cartao = cartoes.nth(20);
	await cartao.scrollIntoViewIfNeeded();
	await capturar(page, "lista rolada");
	await cartao.click();
	await expect(page.getByRole("link", { name: "← Voltar aos imóveis" })).toBeVisible();
	await page.getByRole("link", { name: "← Voltar aos imóveis" }).click();
	await expect(page).toHaveURL((url) => url.pathname === "/");
	await page.waitForTimeout(1500);
	await capturar(page, "de volta aos imóveis");
});
