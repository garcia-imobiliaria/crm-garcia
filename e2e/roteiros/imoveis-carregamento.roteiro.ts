import { mapaLocal } from "../support/mapa-local";

import { capturar, entrar, expect, test } from "./apoio";

/** Espera acrescentada a cada resposta, para o carregamento aparecer na gravação. */
const ATRASO_MS = 900;

test("imóveis: do menu até a lista e o mapa", async ({ page }) => {
	await page.emulateMedia({ colorScheme: "dark" });
	await mapaLocal(page, { limites: { north: 10, south: -40, east: 0, west: -80 } });
	await entrar(page, "gerente");
	await page.goto("/contatos");
	await expect(page.getByRole("heading", { level: 1, name: "Contatos" })).toBeVisible();
	await page.route(
		(url) => url.pathname === "/" || url.searchParams.has("north"),
		async (rota) => {
			const antecipado = Object.keys(rota.request().headers()).some((nome) =>
				nome.endsWith("-prefetch"),
			);
			if (!antecipado) await page.waitForTimeout(ATRASO_MS);
			await rota.continue();
		},
	);
	// A navegação direta mostra o mesmo caminho do menu, que no celular fica numa gaveta.
	const abrirMenu = page.getByRole("button", { name: /menu/i }).first();
	const imoveis = page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Imóveis" });
	if (!(await imoveis.isVisible())) await abrirMenu.click();
	const buscaDaRegiao = page.waitForRequest((pedido) => pedido.url().includes("north="));
	await imoveis.click();
	await page.waitForTimeout(ATRASO_MS / 2);
	await capturar(page, "abrindo a pagina");
	await buscaDaRegiao;
	await page.waitForTimeout(ATRASO_MS / 3);
	await capturar(page, "atualizando pela regiao do mapa");
	await expect(page.getByText(/imóveis nesta região/)).toBeVisible();
	await capturar(page, "lista pronta");
});
