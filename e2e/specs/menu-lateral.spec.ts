import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

/**
 * Left edge of the page content, in pixels.
 *
 * @param page - Test page.
 *
 * @returns `getBoundingClientRect().left` of the page's `<main>`.
 */
async function inicioDoConteudo(page: Page): Promise<number> {
	return page
		.locator("main")
		.first()
		.evaluate((main) => main.getBoundingClientRect().left);
}

test("o painel não busca o site público antes do clique: em produção ele é outro domínio", async ({
	page,
}) => {
	const buscas: string[] = [];
	page.on("request", (pedido) => {
		if (new URL(pedido.url()).pathname === "/site") buscas.push(pedido.url());
	});
	await entrar(page, "corretor");
	await page.goto("/contatos");
	const link = page.getByRole("link", { name: "Abrir site público" });
	await expect(link).toHaveAttribute("href", "/site");
	await link.hover();
	await page.waitForLoadState("networkidle");
	expect(buscas).toEqual([]);
});

test.describe("computador", () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	test("o menu lateral recolhe para ícones, lembra a escolha e volta com Ctrl+B", async ({
		page,
	}) => {
		await entrar(page, "gerente");
		const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
		await expect(navegacao.getByRole("link", { name: "Contatos" })).toBeVisible();
		await expect(page.getByRole("link", { name: /^v\d+\.\d+\.\d+$/ })).toBeVisible();
		const aberto = await inicioDoConteudo(page);
		expect(aberto).toBeGreaterThanOrEqual(200);

		await page.getByRole("button", { name: "Recolher menu lateral" }).click();
		await expect(page.getByRole("button", { name: "Expandir menu lateral" })).toBeVisible();
		await expect.poll(() => inicioDoConteudo(page)).toBeLessThan(100);
		// Recolhido, cada item continua com nome e mostra o rótulo ao passar o mouse.
		const contatos = navegacao.getByRole("link", { name: "Contatos" });
		await contatos.hover();
		await expect(page.getByRole("tooltip", { name: "Contatos" })).toBeVisible();
		// Só com ícones, a marca e o site público continuam com nome para o leitor de tela.
		await expect(page.getByRole("link", { name: /^Garcia/ })).toBeVisible();
		await expect(page.getByRole("link", { name: "Abrir site público" })).toBeVisible();

		await page.reload();
		await expect(page.getByRole("button", { name: "Expandir menu lateral" })).toBeVisible();
		expect(await inicioDoConteudo(page)).toBeLessThan(100);

		await page
			.locator("main")
			.first()
			.click({ position: { x: 5, y: 5 } });
		await page.keyboard.press("Control+b");
		await expect(page.getByRole("button", { name: "Recolher menu lateral" })).toBeVisible();
		await expect.poll(() => inicioDoConteudo(page)).toBeGreaterThanOrEqual(200);
	});
});

test.describe("celular", () => {
	test.use({ viewport: { width: 390, height: 844 } });

	test("o menu abre numa gaveta e o conteúdo começa logo abaixo da barra do topo", async ({
		page,
	}) => {
		await entrar(page, "gerente");
		await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeHidden();
		const titulo = page.getByRole("heading", { level: 1, name: "Imóveis" });
		expect((await titulo.boundingBox())?.y ?? Number.POSITIVE_INFINITY).toBeLessThan(140);

		await page.getByRole("button", { name: "Abrir menu" }).click();
		const gaveta = page.getByRole("dialog", { name: "Menu" });
		await expect(gaveta.getByRole("button", { name: "Sair" })).toBeVisible();
		await gaveta
			.getByRole("navigation", { name: "Navegação principal" })
			.getByRole("link", { name: "Contatos" })
			.click();
		await expect(page).toHaveURL(/\/contatos$/);
		await expect(gaveta).toBeHidden();
	});
});

test("ao estreitar a janela até a largura de celular, a página não passa da tela", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await entrar(page, "gerente");
	await expect(page.getByRole("button", { name: "Recolher menu lateral" })).toBeVisible();
	await page.setViewportSize({ width: 390, height: 844 });
	// Logo após a troca, sem esperar animação: o conteúdo já começa na borda.
	expect(
		await page.evaluate(() => ({
			largura: document.documentElement.scrollWidth,
			inicio: document.querySelector("main")?.getBoundingClientRect().left,
		})),
	).toEqual({ largura: 390, inicio: 0 });
});
