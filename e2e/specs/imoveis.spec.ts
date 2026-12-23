import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { abrirMenuNoCelular, entrar, expect, test } from "../fixtures";

test("corretor cadastra um imóvel, abre a ficha e o encontra na listagem @smoke", async ({
	page,
}) => {
	const titulo = `Apartamento e2e ${String(Date.now())}`;
	await entrar(page, "corretor");
	await page.getByRole("link", { name: /Novo imóvel/ }).click();
	await expect(page.getByRole("heading", { name: "Novo imóvel" })).toBeVisible();

	await page.getByLabel("Logradouro e número").fill("Avenida Epitácio Pessoa, 100");
	await page.getByLabel("Cidade").fill("João Pessoa");
	await page.getByLabel("Bairro").fill("Tambaú");
	await page.getByLabel("UF", { exact: false }).fill("PB");
	await page.getByLabel("CEP").fill("58039000");
	await page.getByLabel("Título do anúncio (100)").fill(titulo);
	await page.getByLabel("Valor de venda").fill("45000000");
	await page.getByRole("button", { name: "Salvar imóvel" }).click();

	await expect(page).toHaveURL(/\/imovel\/[0-9a-f-]{36}$/);
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();

	await abrirMenuNoCelular(page);
	await page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Imóveis" })
		.click();
	await expect(page).toHaveURL((url) => url.pathname === "/");
	await expect(
		page
			.getByRole("region", { name: "Imóveis encontrados" })
			.getByRole("heading", { level: 2, name: titulo, exact: true }),
	).toHaveCount(1);
});

test("ficha e cartão: contagem zerada não aparece", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const marca = faker.string.alpha({ length: 10, casing: "lower" });
	const titulo = `Galpão sem cômodos ${marca}`;
	const { dados } = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({
				tipo_imovel: "galpao",
				finalidade: "venda",
				titulo,
				cidade: `Contagem ${marca}`,
				quartos: 0,
				suites: 0,
				banheiros: 2,
				vagas_garagem: 0,
			}),
		),
		201,
		propertyCreatedResponse,
	);

	await entrar(page, "gerente");
	await page.goto(`/imovel/${dados.id}`);
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	await expect(page.getByText("Quartos", { exact: true })).toBeHidden();
	await expect(page.getByText("Vagas", { exact: true })).toBeHidden();
	await expect(page.getByText("Suítes", { exact: true })).toBeHidden();
	await expect(page.getByText("Banheiros", { exact: true }).locator("..")).toContainText("2");

	await page.goto(`/?busca=${encodeURIComponent(titulo)}`);
	const cartao = page
		.getByRole("region", { name: "Imóveis encontrados" })
		.getByRole("link")
		.filter({ hasText: titulo });
	await expect(cartao).not.toContainText("suíte");
	await expect(cartao).toContainText("2 banheiros");
	await expect(cartao).not.toContainText("quarto");
	await expect(cartao).not.toContainText("vaga");
});

test("formulário: as opções de divulgação ficam em grupos com título e continuam salvando", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const { dados } = checked(
		await gerente.post("/api/imoveis", buildProperty({ tipo_imovel: "casa" })),
		201,
		propertyCreatedResponse,
	);

	await entrar(page, "gerente");
	await page.goto(`/imovel/${dados.id}/editar`);
	const grupos = {
		"Site": ["Publicar no site", "Exibir preço de venda", "Exibir preço de locação"],
		"Grupo OLX": ["Publicar no Grupo OLX", "Destaque no integrador"],
		"Equipe": ["Compartilhar com outros corretores"],
		"Placa e exclusividade": ["Permite colocar placa", "Possui placa atualmente", "Exclusividade"],
	};
	for (const [nome, opcoes] of Object.entries(grupos)) {
		const grupo = page.getByRole("group", { name: nome, exact: true });
		await expect(grupo.getByRole("switch")).toHaveCount(opcoes.length);
		for (const opcao of opcoes)
			await expect(grupo.getByRole("switch", { name: opcao, exact: true })).toBeVisible();
	}
	const olx = page.getByRole("group", { name: "Grupo OLX", exact: true });
	await expect(olx).toContainText(
		"O envio ao Grupo OLX ainda não está ativo. A preferência fica salva para quando estiver.",
	);
	await expect(page.getByText(/Site e portais ainda não conectados/)).toBeHidden();

	await page.getByRole("switch", { name: "Publicar no site" }).check();
	await page.getByRole("switch", { name: "Possui placa atualmente" }).check();
	await page.getByRole("button", { name: "Salvar imóvel" }).click();
	await expect(page).toHaveURL(new RegExp(`/imovel/${dados.id}$`));
	await expect(page.getByRole("switch", { name: "Publicar no site" })).toBeChecked();
	await expect(page.getByRole("switch", { name: "Possui placa" })).toBeChecked();
	await expect(
		page.getByText("As visitas e os contatos gerados pelo anúncio ainda não são medidos."),
	).toBeVisible();
});
