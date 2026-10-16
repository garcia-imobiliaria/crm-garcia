import { propertyCreatedResponse, propertyDetailResponse } from "@crm/shared";
import { buildProperty, checked, png } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";

test("gerente registra uma venda: o status muda e o imóvel sai do site", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({
				tipo_imovel: "casa",
				finalidade: "venda",
				valor_venda: 350000,
				publicado_site: true,
				mostrar_valor_site: true,
			}),
		),
		201,
		propertyCreatedResponse,
	).dados;
	expect((await gerente.upload(`/api/imoveis/${imovel.id}/fotos`, png(), "image/png")).status).toBe(
		201,
	);
	const noSite = await page.goto(`/site/imovel/${imovel.id}`);
	expect(noSite?.status()).toBe(200);

	await entrar(page, "gerente");
	await page.goto(`/imovel/${imovel.id}`);
	await page.getByRole("button", { name: /Registrar fechamento/ }).click();
	await expect(page.getByRole("heading", { name: "Confirmar negócio fechado" })).toBeVisible();
	await page.getByLabel("Modalidade").selectOption("Venda");
	await page.getByLabel("Data do fechamento").fill("2026-01-20");
	await page.getByLabel(/Valor efetivo da venda/).fill("340000");
	await page.getByLabel(/Comissão acordada/).fill("17000");
	await page.getByRole("button", { name: "Confirmar fechamento" }).click();
	// A ficha recarrega com o novo status e mantém a confirmação por escrito, mesmo recarregando a página.
	const confirmacao = page
		.getByRole("status")
		.filter({ hasText: "Venda registrada e enviada ao Arquivo." });
	await expect(page.getByLabel("Situação do imóvel")).toHaveValue("vendido");
	await expect(confirmacao).toBeVisible();
	await page.reload();
	await expect(page.getByLabel("Situação do imóvel")).toHaveValue("vendido");
	await expect(confirmacao).toBeVisible();
	await expectAccessible(page);

	const ficha = checked(
		await gerente.get(`/api/imoveis/${imovel.id}`),
		200,
		propertyDetailResponse,
	).dados;
	expect(ficha.status).toBe("vendido");
	expect(ficha.publicado_site).toBe(false);
	expect(ficha.fechamentos).toHaveLength(1);

	await page.goto(`/site/imovel/${imovel.id}`);
	await expect(
		page.getByRole("heading", { name: "Este imóvel não está disponível na vitrine." }),
	).toBeVisible();
});

test("o fechamento não é oferecido a quem não é da gestão", async ({ page, api }) => {
	const corretor = await api.como("corretor");
	const imovel = checked(
		await corretor.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}`);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await expect(page.getByRole("button", { name: /Registrar fechamento/ })).toBeHidden();
});
