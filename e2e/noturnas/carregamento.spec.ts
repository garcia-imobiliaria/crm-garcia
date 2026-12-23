import { abrirMenuNoCelular, entrar, expect, test } from "../fixtures";
import { gravadorVisual } from "../support/gravador-visual";
import { mapaLocal } from "../support/mapa-local";
import { registros, rotas } from "../support/paginas";
import { AREA_DO_MAPA, SECOES_DO_MENU, vigiarPaginas } from "../support/vigia-visual";

/** The broker's own requests: every other role is sent back to the list. */
const SO_DO_CORRETOR = "/solicitacoes";

test("as seções do menu carregam sem defeito", async ({ page, colorScheme }) => {
	await mapaLocal(page, { limites: AREA_DO_MAPA });
	await entrar(page, "gerente");
	const gravador = await gravadorVisual(page);
	await page.reload();
	await vigiarPaginas(
		page,
		gravador,
		SECOES_DO_MENU.map(([rotulo, caminho]) => ({
			nome: `menu ${caminho}`,
			caminho,
			abrir: async () => {
				await abrirMenuNoCelular(page);
				await page
					.getByRole("navigation", { name: "Navegação principal" })
					.getByRole("link", { name: rotulo })
					.click();
			},
		})),
		colorScheme === "dark" ? "escuro" : "claro",
	);
});

test("todas as páginas do painel abrem sem defeito", async ({ page, api, colorScheme }) => {
	const caminhos = await registros(api);
	await mapaLocal(page, { limites: AREA_DO_MAPA });
	await entrar(page, "administrador");
	const gravador = await gravadorVisual(page);
	await vigiarPaginas(
		page,
		gravador,
		rotas("(painel)")
			.filter((rota) => rota !== SO_DO_CORRETOR)
			.map((rota) => {
				const caminho = caminhos[rota] ?? rota;
				expect(caminho, `falta criar um registro para ${rota}`).not.toContain("[");
				return { nome: rota, caminho, abrir: () => page.goto(caminho) };
			}),
		colorScheme === "dark" ? "escuro" : "claro",
	);
});

test("a página que só o corretor abre carrega sem defeito", async ({ page, colorScheme }) => {
	await entrar(page, "corretor");
	const gravador = await gravadorVisual(page);
	await vigiarPaginas(
		page,
		gravador,
		[{ nome: SO_DO_CORRETOR, caminho: SO_DO_CORRETOR, abrir: () => page.goto(SO_DO_CORRETOR) }],
		colorScheme === "dark" ? "escuro" : "claro",
	);
});
