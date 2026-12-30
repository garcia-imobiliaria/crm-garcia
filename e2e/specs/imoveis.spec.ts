import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { abrirMenuNoCelular, entrar, expect, test } from "../fixtures";

import type { Locator } from "@playwright/test";

/**
 * Lines a value takes on screen, and whether it stays inside the box that holds it.
 *
 * @param elemento - Element whose text is the value.
 *
 * @returns The number of lines and whether the text fits its parent.
 */
async function medirValor(elemento: Locator) {
	return elemento.evaluate((alvo) => {
		const faixa = document.createRange();
		faixa.selectNodeContents(alvo);
		const trechos = Array.from(faixa.getClientRects()).filter((trecho) => trecho.width > 0);
		let linhas = 0;
		let base = Number.NEGATIVE_INFINITY;
		for (const trecho of trechos.toSorted((primeiro, segundo) => primeiro.top - segundo.top)) {
			if (trecho.top >= base - 1) linhas += 1;
			base = Math.max(base, trecho.bottom);
		}
		const caixa = alvo.parentElement?.getBoundingClientRect();
		const cabe =
			caixa !== undefined &&
			trechos.every((trecho) => trecho.left >= caixa.left - 1 && trecho.right <= caixa.right + 1);
		return { linhas, cabe };
	});
}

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
	// O site conta os acessos; os portais ainda não.
	const canal = (nome: string) => page.getByRole("article").filter({ hasText: nome });
	await expect(canal("Grupo OLX")).toContainText(
		"As visitas pelo Grupo OLX ainda não são medidas.",
	);
	await expect(canal("Site da imobiliária")).not.toContainText("não são medidas");
});

test("ficha: a área de exclusão diz o que acontece, conforme o perfil", async ({ page, api }) => {
	const corretor = await api.como("corretor");
	const { dados } = checked(
		await corretor.post("/api/imoveis", buildProperty({ tipo_imovel: "casa" })),
		201,
		propertyCreatedResponse,
	);

	await entrar(page, "gerente");
	await page.goto(`/imovel/${dados.id}`);
	await expect(page.getByRole("heading", { name: "Exclusão do imóvel" })).toBeVisible();
	await expect(
		page.getByText(
			"Excluir apaga de vez o cadastro, com fotos, documentos, vínculos e histórico; os registros no Arquivo ficam, e um imóvel com contrato não pode ser excluído.",
		),
	).toBeVisible();

	await page.context().clearCookies();
	await entrar(page, "corretor");
	await page.goto(`/imovel/${dados.id}`);
	await expect(page.getByRole("heading", { name: "Exclusão do imóvel" })).toBeVisible();
	await expect(
		page.getByText(
			"O imóvel só é excluído se um administrador ou gerente aprovar a solicitação, e então o cadastro, com fotos, documentos, vínculos e histórico, é apagado de vez.",
		),
	).toBeVisible();
});

for (const largura of [1280, 390]) {
	test(`ficha a ${String(largura)} px: preços e áreas não quebram no meio do valor`, async ({
		page,
		api,
	}) => {
		const gerente = await api.como("gerente");
		const { dados } = checked(
			await gerente.post(
				"/api/imoveis",
				buildProperty({
					tipo_imovel: "galpao",
					finalidade: "venda",
					valor_venda: 1_065_000,
					valor_condominio: 1250,
					area_util: 5586.33,
					area_total: 6400,
				}),
			),
			201,
			propertyCreatedResponse,
		);

		await page.setViewportSize({ width: largura, height: 800 });
		await entrar(page, "gerente");
		await page.goto(`/imovel/${dados.id}`);
		for (const valor of [/^R\$\s1\.065\.000,00$/, /^5\.586,33\s+m²$/, /^R\$\s1\.250,00$/]) {
			const elemento = page.getByText(valor).first();
			await expect(elemento).toBeVisible();
			expect(await medirValor(elemento), valor.source).toEqual({ linhas: 1, cabe: true });
		}
		const sobra = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
		);
		expect(sobra, "a página não rola para o lado").toBeLessThanOrEqual(0);
	});
}
