import { entrar, expect, test } from "../fixtures";
import { gravadorVisual } from "../support/gravador-visual";
import { mapaLocal } from "../support/mapa-local";
import { AREA_DO_MAPA, SECOES_DO_MENU, vigiarPaginas } from "../support/vigia-visual";

test.use({ colorScheme: "dark", viewport: { width: 1280, height: 800 } });

// As outras páginas, larguras e o tema claro rodam à noite (e2e/noturnas).
test("as páginas do menu carregam sem piscar, pular ou clarear a tela", async ({ page }) => {
	test.setTimeout(60_000);
	await mapaLocal(page, { limites: AREA_DO_MAPA });
	await entrar(page, "gerente");
	const gravador = await gravadorVisual(page);
	await page.reload();
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await expect(menu).toBeVisible();
	await vigiarPaginas(
		page,
		gravador,
		SECOES_DO_MENU.map(([rotulo, caminho]) => ({
			nome: caminho,
			caminho,
			abrir: () => menu.getByRole("link", { name: rotulo }).click(),
		})),
		"escuro",
	);
});
