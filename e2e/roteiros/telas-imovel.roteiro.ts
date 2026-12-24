import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

test("telas do imóvel: ficha, divulgação, exclusão e site", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const titulo = "Galpão logístico às margens da BR-230";
	const { dados } = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({
				tipo_imovel: "galpao",
				finalidade: "venda",
				titulo,
				cidade: "Cabedelo",
				valor_venda: 1_065_000,
				valor_condominio: 1_250,
				area_util: 5586.33,
				area_total: 6400,
				quartos: 0,
				suites: 0,
				banheiros: 0,
				vagas_garagem: 0,
			}),
			mostrar_valor_site: true,
			publicado_site: true,
		}),
		201,
		propertyCreatedResponse,
	);

	await entrar(page, "gerente");
	await page.goto(`/imovel/${dados.id}`);
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	await capturar(page, "ficha");
	await page.getByRole("heading", { name: "Preços e encargos" }).scrollIntoViewIfNeeded();
	await capturar(page, "precos");
	await page.getByRole("heading", { name: "Divulgação e desempenho" }).evaluate((alvo) => {
		alvo.scrollIntoView();
	});
	await capturar(page, "desempenho");
	await page.getByRole("button", { name: "Excluir imóvel" }).scrollIntoViewIfNeeded();
	await capturar(page, "exclusao");

	await page.goto(`/imovel/${dados.id}/editar`);
	await page.getByRole("heading", { name: "Divulgação e portais" }).evaluate((alvo) => {
		alvo.scrollIntoView();
	});
	await page.getByRole("switch", { name: "Exclusividade" }).scrollIntoViewIfNeeded();
	await capturar(page, "divulgacao");

	await page.goto("/site?busca=Cabedelo#imoveis");
	const cartao = page.getByRole("link", { name: new RegExp(titulo) });
	await cartao.scrollIntoViewIfNeeded();
	await capturar(page, "site cartao");
	await page.goto(`/site/imovel/${dados.id}`);
	await page.getByText("Um pouco mais sobre este imóvel").scrollIntoViewIfNeeded();
	await capturar(page, "site imovel");
});
