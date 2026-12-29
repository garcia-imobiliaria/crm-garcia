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
	await page
		.getByRole("article")
		.filter({ hasText: novoTitulo })
		.getByRole("button", { name: "Recusar" })
		.click();
	const dialogo = page.getByRole("dialog", { name: "Recusar solicitação" });
	await dialogo.getByRole("textbox", { name: "Motivo da recusa" }).fill("O título atual é melhor.");
	await dialogo.getByRole("button", { name: "Recusar solicitação" }).click();
	await expect(page.getByText(novoTitulo)).toBeHidden();
	const depois = checked(
		await gerente.get(`/api/imoveis/${imovel.id}`),
		200,
		propertyDetailResponse,
	).dados;
	expect(depois.titulo).toBe(imovel.titulo);
});

test("o pedido mostra cada campo com o nome e o valor do formulário, para a gestão e para quem pediu", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const titulo = `Casa legível ${faker.string.alpha({ length: 6 })}`;
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({
				titulo,
				tipo_imovel: "casa",
				finalidade: "venda",
				situacao: "pronto",
				visivel_corretores: true,
				caracteristicas: [],
				dados_complementares: { varandas: 1 },
			}),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const corretor = await api.como("corretor");
	const pedido = await corretor.put(`/api/imoveis/${imovel.id}`, {
		situacao: "em_construcao",
		caracteristicas: ["piscina_privativa"],
		dados_complementares: { varandas: 2, aceita_permuta: true },
	});
	expect(pedido.status).toBe(202);

	const conferir = async () => {
		const cartao = page.getByRole("article").filter({ hasText: titulo });
		const linha = (rotulo: string) =>
			cartao.locator(".crm-change").filter({ has: page.getByText(rotulo, { exact: true }) });
		await expect(linha("Etapa da construção")).toContainText(/Pronto.*Em construção/s);
		await expect(linha("Varandas")).toContainText(/1.*2/s);
		await expect(linha("Aceita permuta")).toContainText("Sim");
		await expect(linha("Características")).toContainText(/RETIRAR.*Nada.*INCLUIR.*Piscina/s);
		await expect(cartao).not.toContainText(/object Object|em_construcao|dados complementares/);
	};
	await entrar(page, "gerente");
	await page.goto("/solicitacoes-edicao");
	await conferir();
	await sair(page);
	await entrar(page, "corretor");
	await page.goto("/solicitacoes-edicao");
	await conferir();
});
