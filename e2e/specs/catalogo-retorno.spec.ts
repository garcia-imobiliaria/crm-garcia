import { entrar, expect, test } from "../fixtures";
import { mapaLocal } from "../support/mapa-local";

import type { Locator, Page } from "@playwright/test";

/**
 * Vertical scroll of the catalogue list (it scrolls inside its own box).
 *
 * @param lista - The "Imóveis encontrados" region.
 *
 * @returns `scrollTop` of the list.
 */
async function rolagem(lista: Locator): Promise<number> {
	return lista.evaluate((elemento) => elemento.scrollTop);
}

/**
 * Scrolls the list past its first page and opens a card of the second one.
 *
 * @param page - Test page.
 *
 * @returns The opened card's address and the list's scroll when it was opened.
 */
async function abrirImovelDaSegundaPagina(page: Page): Promise<{ href: string; topo: number }> {
	const lista = page.getByRole("region", { name: "Imóveis encontrados" });
	const cartoes = lista.getByRole("link");
	await expect(cartoes.first()).toBeVisible();
	await cartoes.last().scrollIntoViewIfNeeded();
	await expect.poll(() => cartoes.count()).toBeGreaterThan(22);
	const cartao = cartoes.nth(22);
	await cartao.scrollIntoViewIfNeeded();
	const href = (await cartao.getAttribute("href")) ?? "";
	const topo = await rolagem(lista);
	expect(topo).toBeGreaterThan(500);
	await cartao.click();
	await expect(page).toHaveURL(href);
	return { href, topo };
}

for (const [como, voltar] of [
	[
		"pelo link da ficha",
		(page: Page) => page.getByRole("link", { name: "← Voltar aos imóveis" }).click(),
	],
	[
		"pelo menu",
		(page: Page) =>
			page
				.getByRole("navigation", { name: "Navegação principal" })
				.getByRole("link", { name: "Imóveis" })
				.click(),
	],
	["pelo voltar do navegador", (page: Page) => page.goBack()],
] as const) {
	test(`ao voltar aos imóveis ${como}, a lista continua onde estava`, async ({ page }) => {
		await entrar(page, "gerente");
		const { href, topo } = await abrirImovelDaSegundaPagina(page);
		await voltar(page);
		await expect(page).toHaveURL((url) => url.pathname === "/");
		const lista = page.getByRole("region", { name: "Imóveis encontrados" });
		const cartao = lista.locator(`a[href="${href}"]`);
		await expect(cartao).toBeInViewport();
		await expect.poll(() => rolagem(lista)).toBeGreaterThan(topo - 40);
	});
}

test("trocar de filtro depois de voltar começa a lista do topo", async ({ page }) => {
	await entrar(page, "gerente");
	await abrirImovelDaSegundaPagina(page);
	await page.goBack();
	const lista = page.getByRole("region", { name: "Imóveis encontrados" });
	await expect.poll(() => rolagem(lista)).toBeGreaterThan(500);
	await page.getByRole("button", { name: "Venda" }).click();
	await expect.poll(() => rolagem(lista)).toBe(0);
});

test("com o mapa enquadrando os imóveis depois de abrir, a lista volta onde estava", async ({
	page,
}) => {
	// O mapa informa a área visível só depois de carregar: a consulta muda e a posição tem de valer.
	await mapaLocal(page, { limites: { north: 10, south: -40, east: 0, west: -80 } });
	const pedidos: string[] = [];
	page.on("request", (pedido) => {
		if (pedido.url().includes("/api/imoveis?")) pedidos.push(pedido.url());
	});
	await entrar(page, "gerente");
	await expect.poll(() => pedidos.some((url) => url.includes("north="))).toBe(true);
	const { href, topo } = await abrirImovelDaSegundaPagina(page);
	await page.getByRole("link", { name: "← Voltar aos imóveis" }).click();
	const lista = page.getByRole("region", { name: "Imóveis encontrados" });
	await expect(lista.locator(`a[href="${href}"]`)).toBeInViewport();
	await expect.poll(() => rolagem(lista)).toBeGreaterThan(topo - 40);
});
