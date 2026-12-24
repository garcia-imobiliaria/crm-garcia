import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

import type { Api } from "../fixtures";

const botaoFiltros = (page: Page) =>
	page.getByRole("button", { name: "Filtros avançados", exact: true });
const aplicarFiltros = (page: Page) => page.getByRole("button", { name: "Aplicar filtros" });
const parametro = (page: Page, nome: string) => new URL(page.url()).searchParams.get(nome);

/**
 * Three properties of one neighbourhood, of which only one is for rent with three bedrooms.
 *
 * @param api - Test API.
 *
 * @returns The neighbourhood's name.
 */
async function criarBairro(api: Api): Promise<string> {
	const gerente = await api.como("gerente");
	const bairro = `Bairro ${faker.string.alpha({ length: 10, casing: "lower" })}`;
	for (const extra of [
		{ finalidade: "aluguel", quartos: 3 },
		{ finalidade: "venda", quartos: 3 },
		{ finalidade: "aluguel", quartos: 1 },
	] as const)
		checked(
			await gerente.post(
				"/api/imoveis",
				buildProperty({ tipo_imovel: "casa", status: "disponivel", bairro, ...extra }),
			),
			201,
			propertyCreatedResponse,
		);
	return bairro;
}

test("escolher a Finalidade mantém o que já foi digitado e tudo é aplicado junto", async ({
	page,
	api,
}) => {
	const bairro = await criarBairro(api);
	await entrar(page, "gerente");
	await botaoFiltros(page).click();
	await page.getByRole("textbox", { name: "Bairro" }).fill(bairro);
	await page.getByRole("spinbutton", { name: "Quartos (mínimo)" }).fill("3");
	await page.getByRole("combobox", { name: "Finalidade" }).selectOption("aluguel");

	await expect(page.getByRole("textbox", { name: "Bairro" })).toHaveValue(bairro);
	await expect(page.getByRole("spinbutton", { name: "Quartos (mínimo)" })).toHaveValue("3");
	expect(parametro(page, "finalidade")).toBeNull();

	await aplicarFiltros(page).click();
	await expect(page.getByText("1 imóvel", { exact: true })).toBeVisible();
	await expect.poll(() => parametro(page, "finalidade")).toBe("aluguel");
	expect(parametro(page, "bairro")).toBe(bairro);
	expect(parametro(page, "quartos_min")).toBe("3");
});

test("os botões de modalidade valem na hora e a escolha continua depois de outro filtro", async ({
	page,
	api,
}) => {
	const bairro = await criarBairro(api);
	await entrar(page, "gerente");
	const temporada = page.getByRole("button", { name: "Temporada", exact: true });
	await temporada.click();
	await expect(temporada).toHaveAttribute("aria-pressed", "false");
	await expect.poll(() => parametro(page, "modalidades")).toBe("venda,aluguel");

	await botaoFiltros(page).click();
	await page.getByRole("textbox", { name: "Bairro" }).fill(bairro);
	await aplicarFiltros(page).click();
	await expect(page.getByText("3 imóveis", { exact: true })).toBeVisible();
	expect(parametro(page, "modalidades")).toBe("venda,aluguel");
	expect(parametro(page, "finalidade")).toBeNull();
	await expect(temporada).toHaveAttribute("aria-pressed", "false");

	// A Finalidade escolhida no painel substitui os botões.
	await botaoFiltros(page).click();
	await page.getByRole("combobox", { name: "Finalidade" }).selectOption("aluguel");
	await aplicarFiltros(page).click();
	await expect(page.getByText("2 imóveis", { exact: true })).toBeVisible();
	expect(parametro(page, "finalidade")).toBe("aluguel");
	expect(parametro(page, "modalidades")).toBeNull();
});

test("uma modalidade só, nos botões: aplicar a mantém e Todos a desfaz", async ({ page, api }) => {
	const bairro = await criarBairro(api);
	await entrar(page, "gerente");
	for (const nome of ["Aluguel", "Temporada"])
		await page.getByRole("button", { name: nome, exact: true }).click();
	await expect.poll(() => parametro(page, "modalidades")).toBe("venda");

	await botaoFiltros(page).click();
	await expect(page.getByRole("combobox", { name: "Finalidade" })).toHaveValue("venda");
	await page.getByRole("textbox", { name: "Bairro" }).fill(bairro);
	await aplicarFiltros(page).click();
	await expect(page.getByText("1 imóvel", { exact: true })).toBeVisible();
	expect(parametro(page, "modalidades")).toBe("venda");

	await botaoFiltros(page).click();
	await page.getByRole("combobox", { name: "Finalidade" }).selectOption("Todos");
	await aplicarFiltros(page).click();
	await expect(page.getByText("3 imóveis", { exact: true })).toBeVisible();
	expect(parametro(page, "modalidades")).toBeNull();
	await expect(page.getByRole("button", { name: "Aluguel", exact: true })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
});
