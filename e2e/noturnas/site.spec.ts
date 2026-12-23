import { test } from "../fixtures";
import { gravadorVisual } from "../support/gravador-visual";
import { mapaLocal } from "../support/mapa-local";
import { registros, rotas } from "../support/paginas";
import { vigiarPaginas } from "../support/vigia-visual";

test("todas as páginas do site abrem sem defeito", async ({ page, api }) => {
	const caminhos = await registros(api);
	await mapaLocal(page);
	const gravador = await gravadorVisual(page);
	await vigiarPaginas(
		page,
		gravador,
		rotas("site").map((rota) => {
			const caminho = caminhos[rota] ?? rota;
			return { nome: rota, caminho, abrir: () => page.goto(caminho) };
		}),
		"claro",
	);
});
