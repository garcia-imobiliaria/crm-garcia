import { propertyCreatedResponse, propertyDetailResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, sair, test } from "../fixtures";

test("edição de um imóvel de outro usuário vira pedido; o gerente aprova e a mudança aparece", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda", visivel_corretores: true }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const novoTitulo = `Título proposto ${faker.string.alpha({ length: 6 })}`;

	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}/editar`);
	await page.getByLabel("Título do anúncio (100)").fill(novoTitulo);
	await expect(
		page.getByText("As alterações serão enviadas para aprovação da gestão."),
	).toBeVisible();
	await page.getByRole("button", { name: "Enviar para aprovação" }).click();
	await expect(page).toHaveURL(/\/solicitacoes-edicao\?enviado=1$/);

	// O cadastro só muda depois da aprovação.
	const antes = checked(
		await gerente.get(`/api/imoveis/${imovel.id}`),
		200,
		propertyDetailResponse,
	).dados;
	expect(antes.titulo).toBe(imovel.titulo);

	await sair(page);
	await entrar(page, "gerente");
	await page.goto("/solicitacoes-edicao");
	await expect(page.getByText(novoTitulo)).toBeVisible();
	await page.getByRole("button", { name: "Aprovar alterações" }).first().click();
	await expect(page.getByText(novoTitulo)).toBeHidden();

	await page.goto(`/imovel/${imovel.id}`);
	await expect(page.getByRole("heading", { level: 1, name: novoTitulo })).toBeVisible();
});

test("o gerente recusa um pedido e o cadastro permanece", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda", visivel_corretores: true }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const corretor = await api.como("corretor");
	const novoTitulo = `Recusado ${faker.string.alpha({ length: 6 })}`;
	expect((await corretor.put(`/api/imoveis/${imovel.id}`, { titulo: novoTitulo })).status).toBe(
		202,
	);

	await entrar(page, "gerente");
	await page.goto("/solicitacoes-edicao");
	await expect(page.getByText(novoTitulo)).toBeVisible();
	await page.getByRole("button", { name: "Recusar pedido" }).first().click();
	await expect(page.getByText(novoTitulo)).toBeHidden();
	const depois = checked(
		await gerente.get(`/api/imoveis/${imovel.id}`),
		200,
		propertyDetailResponse,
	).dados;
	expect(depois.titulo).toBe(imovel.titulo);
});
