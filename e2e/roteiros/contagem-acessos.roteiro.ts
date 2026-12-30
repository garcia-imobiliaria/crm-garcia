import { propertyCreatedResponse, siteEventInput } from "@crm/shared";
import { buildProperty, checked, png } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

test("contagem de acessos na ficha e mapa a pedido no celular", async ({ page, api, request }) => {
	const gerente = await api.como("gerente");
	const titulo = "Casa com quintal no Bessa";
	const { dados } = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({
				tipo_imovel: "casa",
				finalidade: "venda",
				titulo,
				cidade: "João Pessoa",
				bairro: "Bessa",
				valor_venda: 720_000,
				latitude: -7.0831,
				longitude: -34.8337,
			}),
			publicado_site: true,
		}),
		201,
		propertyCreatedResponse,
	);
	const foto = png({ width: 1200, height: 800, rgb: [96, 150, 170] });
	expect((await gerente.upload(`/api/imoveis/${dados.id}/fotos`, foto, "image/png")).status).toBe(
		201,
	);

	await page.goto("/site");
	await page.locator("#imoveis").evaluate((alvo) => {
		alvo.scrollIntoView();
	});
	await page.waitForTimeout(600);
	await capturar(page, "busca");
	await page.goto(`/site/imovel/${dados.id}`);
	await page.getByRole("heading", { name: "Seu próximo bairro" }).evaluate((alvo) => {
		alvo.scrollIntoView({ block: "center" });
	});
	await page.waitForTimeout(600);
	await capturar(page, "imovel mapa");

	// Mais alguns acessos de exemplo, para a ficha ter números.
	for (const evento of [...Array<"visualizacao">(23).fill("visualizacao"), "contato", "contato"])
		await request.post("/site/acessos", {
			data: siteEventInput.parse({ evento, imovel_id: dados.id }),
		});
	await entrar(page, "gerente");
	await page.goto(`/imovel/${dados.id}`);
	await page.getByRole("heading", { name: "Divulgação e desempenho" }).evaluate((alvo) => {
		alvo.scrollIntoView();
	});
	await page.waitForTimeout(400);
	await capturar(page, "ficha");
	await page.goto("/site/privacidade");
	await page.getByRole("heading", { name: "Cookies e escolhas" }).evaluate((alvo) => {
		alvo.scrollIntoView({ block: "center" });
	});
	await capturar(page, "privacidade");
});
