import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

import type { Api } from "../fixtures";

/**
 * A published and an unpublished property of the manager in one neighbourhood, both visible to
 * the corretores.
 *
 * @param api - Test API.
 *
 * @returns The neighbourhood and both properties.
 */
async function criarDupla(api: Api) {
	const gerente = await api.como("gerente");
	const bairro = `Bairro ${faker.string.alpha({ length: 10, casing: "lower" })}`;
	const criar = async (titulo: string, publicado: boolean) =>
		checked(
			await gerente.post(
				"/api/imoveis",
				buildProperty({
					titulo: `${titulo} ${bairro}`,
					bairro,
					status: "disponivel",
					publicado_site: publicado,
					visivel_corretores: true,
				}),
			),
			201,
			propertyCreatedResponse,
		).dados;
	return {
		bairro,
		publicado: await criar("Publicado", true),
		oculto: await criar("Oculto", false),
	};
}

const cartoes = (page: Page) =>
	page.getByRole("region", { name: "Imóveis encontrados" }).getByRole("link");

test("o cartão diz que o imóvel está no site e o filtro separa os dois casos", async ({
	page,
	api,
}) => {
	const { bairro, publicado, oculto } = await criarDupla(api);
	await entrar(page, "corretor");
	const busca = page.getByRole("textbox", { name: "Pesquisar imóveis" });
	await busca.fill(bairro);
	await busca.press("Enter");
	await expect(cartoes(page)).toHaveCount(2);
	const doPublicado = cartoes(page).filter({ hasText: publicado.titulo ?? "" });
	const doOculto = cartoes(page).filter({ hasText: oculto.titulo ?? "" });
	await expect(doPublicado.getByRole("img", { name: "No site" })).toBeVisible();
	await expect(doOculto.getByRole("img", { name: "Disponível" })).toBeVisible();
	await expect(doOculto.getByRole("img", { name: "No site" })).toHaveCount(0);

	const filtrar = async (opcao: string) => {
		await page.getByRole("button", { name: "Filtros avançados", exact: true }).click();
		await page.getByRole("combobox", { name: "No site" }).selectOption({ label: opcao });
		await page.getByRole("button", { name: "Aplicar filtros" }).click();
	};
	await filtrar("Sim");
	await expect(cartoes(page)).toHaveCount(1);
	await expect(doPublicado).toBeVisible();
	await expect.poll(() => new URL(page.url()).searchParams.get("no_site")).toBe("true");

	// A escolha continua no painel e sobrevive a recarregar a página.
	await page.reload();
	await expect(cartoes(page)).toHaveCount(1);
	await filtrar("Não");
	await expect(cartoes(page)).toHaveCount(1);
	await expect(doOculto).toBeVisible();
	await filtrar("Todos");
	await expect(cartoes(page)).toHaveCount(2);
});

test("o Arquivo não tem a etiqueta nem o filtro No site", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/arquivo");
	await page.getByRole("button", { name: "Filtros avançados", exact: true }).click();
	const painel = page.getByRole("dialog", { name: "Filtros avançados" });
	await expect(painel.getByRole("combobox", { name: "Finalidade" })).toBeVisible();
	await expect(painel.getByRole("combobox", { name: "No site" })).toHaveCount(0);
	await expect(page.getByRole("img", { name: "No site" })).toHaveCount(0);
});

test("fora do site, a ficha diz por quê e a quem o corretor pede a publicação", async ({
	page,
	api,
}) => {
	const { oculto, publicado } = await criarDupla(api);
	const gerente = await api.como("gerente");
	expect((await gerente.put(`/api/imoveis/${publicado.id}`, { status: "inativo" })).status).toBe(
		200,
	);
	await entrar(page, "corretor");
	const secao = page.getByRole("region", { name: "Imóvel no site" });
	const pedir = "Peça à gestão ou a quem cadastrou o imóvel.";

	await page.goto(`/imovel/${oculto.id}`);
	await expect(secao.getByText("“Publicar no site” está desligado.")).toBeVisible();
	await expect(secao.getByText(pedir)).toBeVisible();
	await expect(secao.getByRole("link", { name: /Abrir no site/ })).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Compartilhar" })).toHaveCount(0);

	await page.goto(`/imovel/${publicado.id}`);
	await expect(secao.getByText("O imóvel está inativo.")).toBeVisible();
	await expect(secao.getByText("“Publicar no site” está desligado.")).toHaveCount(0);

	// Quem pode publicar não é mandado pedir a ninguém.
	await entrar(page, "gerente");
	await page.goto(`/imovel/${oculto.id}`);
	await expect(secao.getByText("“Publicar no site” está desligado.")).toBeVisible();
	await expect(secao.getByText(pedir)).toHaveCount(0);
});
