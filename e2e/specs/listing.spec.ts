import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

test("filtros por busca, status e finalidade reduzem a listagem @smoke", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const marca = faker.string.alpha({ length: 10, casing: "lower" });
	const cidade = `Cidade ${marca}`;
	for (const extra of [
		{ finalidade: "venda", status: "disponivel" },
		{ finalidade: "aluguel", status: "disponivel" },
		{ finalidade: "venda", status: "vendido" },
	] as const)
		checked(
			await gerente.post("/api/imoveis", buildProperty({ tipo_imovel: "casa", cidade, ...extra })),
			201,
			propertyCreatedResponse,
		);

	await entrar(page, "gerente");
	await page.getByRole("textbox", { name: "Pesquisar imóveis" }).fill(cidade);
	await page.getByRole("button", { name: "Aplicar", exact: true }).click();
	// Por padrão só os disponíveis aparecem.
	await expect(page.getByText("2 imóveis", { exact: true })).toBeVisible();

	// O nome acessível é só o texto: a seta é desenho, fora da leitura de tela.
	// Com o painel aberto (modal), o resto da página sai da árvore de acessibilidade.
	const filtros = page.getByRole("button", {
		name: "Filtros avançados",
		exact: true,
		includeHidden: true,
	});
	await expect(filtros).toHaveAttribute("aria-expanded", "false");
	await filtros.click();
	await expect(filtros).toHaveAttribute("aria-expanded", "true");
	await page.getByLabel("Status").selectOption("Todos");
	await page.getByRole("button", { name: "Aplicar filtros" }).click();
	await expect(page.getByText("3 imóveis", { exact: true })).toBeVisible();

	await filtros.click();
	await page.getByLabel("Finalidade").selectOption("Locação");
	await page.getByRole("button", { name: "Aplicar filtros" }).click();
	await expect(page.getByText("1 imóvel", { exact: true })).toBeVisible();
});

test("a listagem carrega mais imóveis ao chegar ao fim, sem repetir os já exibidos", async ({
	page,
}) => {
	await entrar(page, "gerente");
	const cartoes = page.getByRole("region", { name: "Imóveis encontrados" }).getByRole("link");
	// A primeira página tem 20 imóveis; a seguinte entra sozinha (rolagem infinita) ou pelo botão.
	await expect(cartoes.first()).toBeVisible();
	await cartoes.last().scrollIntoViewIfNeeded();
	await expect.poll(() => cartoes.count()).toBeGreaterThan(20);
	const enderecos = await cartoes.evaluateAll((links) =>
		links.map((link) => link.getAttribute("href")),
	);
	expect(new Set(enderecos).size).toBe(enderecos.length);
});
