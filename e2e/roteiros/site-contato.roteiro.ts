import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, png } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

test("site: contato à mão no celular e botões de preço da ficha", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const titulo = "Apartamento com varanda no Bessa";
	const { dados } = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({
				tipo_imovel: "apartamento",
				finalidade: "venda",
				titulo,
				cidade: "João Pessoa",
				bairro: "Bessa",
				valor_venda: 480_000,
			}),
			publicado_site: true,
		}),
		201,
		propertyCreatedResponse,
	);
	for (const rgb of [
		[96, 150, 170],
		[170, 140, 100],
	] as const)
		expect(
			(
				await gerente.upload(
					`/api/imoveis/${dados.id}/fotos`,
					png({ width: 1200, height: 800, rgb: [...rgb] }),
					"image/png",
				)
			).status,
		).toBe(201);

	await page.goto("/site");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await capturar(page, "inicio");
	await page.goto(`/site/imovel/${dados.id}`);
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	await capturar(page, "imovel");
	await page.getByText("Um pouco mais sobre este imóvel").scrollIntoViewIfNeeded();
	await page.waitForTimeout(600);
	await capturar(page, "imovel mais abaixo");
	await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
	await page.evaluate(() => {
		window.scrollTo(0, document.documentElement.scrollHeight);
	});
	await page.waitForTimeout(600);
	await capturar(page, "rodape");

	await entrar(page, "gerente");
	await page.goto(`/imovel/${dados.id}`);
	await page.getByRole("heading", { name: "Divulgação e desempenho" }).evaluate((alvo) => {
		alvo.scrollIntoView();
	});
	await capturar(page, "precos no site");
});
