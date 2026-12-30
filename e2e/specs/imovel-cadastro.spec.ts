import { propertyCreatedResponse, propertyListResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";
import { mapaLocal } from "../support/mapa-local";

import type { Page } from "@playwright/test";

/** Aviso de quem sai com o formulário alterado. */
const AVISO = /Sair sem salvar\?/;

/**
 * Abre o cadastro e preenche o mínimo para salvar.
 *
 * @param page - Página do corretor.
 * @param cidade - Cidade do imóvel, para achá-lo depois.
 */
async function preencher(page: Page, cidade: string) {
	await page.goto("/imovel/novo");
	const rua = page.getByRole("combobox", { name: "Logradouro e número" });
	await rua.fill("Avenida Exemplo, 100");
	await rua.press("Escape");
	for (const [rotulo, valor] of [
		["Cidade", cidade],
		["Bairro", "Bessa"],
		["UF", "PB"],
		["CEP", "58035-000"],
	] as const)
		await page.getByRole("textbox", { name: rotulo, exact: true }).fill(valor);
	await page.getByRole("textbox", { name: "Valor de venda" }).fill("35000000");
}

test.beforeEach(async ({ page }) => {
	await mapaLocal(page);
	await entrar(page, "corretor");
});

test("um segundo toque em salvar não cadastra o imóvel em dobro", async ({ page, api }) => {
	const cidade = faker.string.alpha({ length: 12, casing: "lower" });
	await preencher(page, cidade);
	const pagina = Promise.withResolvers<undefined>();
	const pedida = page.waitForRequest(/\/imovel\/[0-9a-f-]{36}(\?|$)/);
	await page.route(/\/imovel\/[0-9a-f-]{36}(\?|$)/, async (rota) => {
		await pagina.promise;
		await rota.continue();
	});
	await page.getByRole("button", { name: "Salvar imóvel" }).click();
	await pedida;
	// O imóvel já foi gravado e a página dele ainda carrega.
	await expect(page.getByRole("button", { name: "Salvando…" })).toBeDisabled();
	pagina.resolve(undefined);
	await expect(page).toHaveURL(/\/imovel\/[0-9a-f-]{36}$/);
	const corretor = await api.como("corretor");
	const lista = checked(
		await corretor.get(`/api/imoveis?cidade=${cidade}`),
		200,
		propertyListResponse,
	);
	expect(lista.total).toBe(1);
	// Ninguém escolheu esconder o preço: no site ele aparece.
	expect(lista.dados[0]?.mostrar_valor_site).toBe(true);
});

test("a conexão cai depois de gravar: tentar de novo guarda a última versão, uma vez só", async ({
	page,
	api,
}) => {
	const cidade = faker.string.alpha({ length: 12, casing: "lower" });
	await preencher(page, cidade);
	const titulo = page.getByRole("textbox", { name: /^Título do anúncio/ });
	await titulo.fill("Primeira versão");
	await page.route(
		"**/api/imoveis",
		async (rota) => {
			await rota.fetch();
			await rota.abort("connectionreset");
		},
		{ times: 1 },
	);
	const salvar = page.getByRole("button", { name: "Salvar imóvel" });
	await salvar.click();
	await expect(page.locator("footer").getByRole("alert")).toBeVisible();
	await titulo.fill("Segunda versão");
	await salvar.click();
	await expect(page.getByRole("heading", { name: "Segunda versão" })).toBeVisible();
	const corretor = await api.como("corretor");
	const lista = checked(
		await corretor.get(`/api/imoveis?cidade=${cidade}`),
		200,
		propertyListResponse,
	);
	expect(lista.total).toBe(1);
});

test("CEP e UF inválidos são marcados no campo, sem enviar", async ({ page }) => {
	// No celular, a barra do topo e a de salvar ficam por cima do formulário.
	await page.setViewportSize({ width: 390, height: 844 });
	await preencher(page, "João Pessoa");
	let envios = 0;
	page.on("request", (pedido) => {
		if (pedido.method() === "POST" && pedido.url().endsWith("/api/imoveis")) envios++;
	});
	const salvar = page.getByRole("button", { name: "Salvar imóvel" });
	for (const [rotulo, errado, certo] of [
		["CEP", "123", "58035-000"],
		["UF", "XX", "PB"],
	] as const) {
		const campo = page.getByRole("textbox", { name: rotulo, exact: true });
		await campo.fill(errado);
		await salvar.click();
		await expect(campo).toBeFocused();
		await expect(campo).toBeInViewport();
		await expect
			.poll(
				async () =>
					await campo.evaluate((elemento) => {
						const { left, top, width, height } = elemento.getBoundingClientRect();
						return document.elementFromPoint(left + width / 2, top + height / 2) === elemento;
					}),
				{ message: `${rotulo} visível, sem barra por cima` },
			)
			.toBe(true);
		await expect(campo).toHaveJSProperty("validity.valid", false);
		await campo.fill(certo);
		await expect(campo).toHaveJSProperty("validity.valid", true);
	}
	expect(envios).toBe(0);
	await salvar.click();
	await expect(page).toHaveURL(/\/imovel\/[0-9a-f-]{36}$/);
});

test("sair com o formulário alterado pergunta antes, por qualquer caminho", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("link", { name: "Novo imóvel" }).click();
	const bairro = page.getByRole("textbox", { name: "Bairro", exact: true });
	await bairro.fill("Bessa");
	const avisos: string[] = [];
	let sair = false;
	page.on("dialog", async (dialogo) => {
		avisos.push(dialogo.type() === "beforeunload" ? "beforeunload" : dialogo.message());
		await (sair ? dialogo.accept() : dialogo.dismiss());
	});

	await page.getByRole("link", { name: "Voltar aos imóveis" }).click();
	await expect.poll(() => avisos.length).toBe(1);
	expect(avisos[0]).toMatch(AVISO);
	await expect(bairro).toHaveValue("Bessa");

	await page.evaluate(() => {
		history.back();
	});
	await expect.poll(() => avisos.length).toBe(2);
	expect(avisos[1]).toMatch(AVISO);
	await expect(page).toHaveURL(/\/imovel\/novo$/);
	await expect(bairro).toHaveValue("Bessa");

	await bairro.press("End");
	await page.evaluate(() => {
		location.reload();
	});
	await expect.poll(() => avisos.length).toBe(3);
	expect(avisos[2]).toBe("beforeunload");
	await expect(bairro).toHaveValue("Bessa");

	sair = true;
	await page.getByRole("link", { name: "Voltar aos imóveis" }).click();
	await expect(page).toHaveURL(/\/\?status=disponivel$/);
	expect(avisos).toHaveLength(4);
});

test("sem alterações, ou depois de salvar, ninguém pergunta nada", async ({ page, api }) => {
	const avisos: string[] = [];
	page.on("dialog", async (dialogo) => {
		avisos.push(dialogo.message());
		await dialogo.accept();
	});
	const corretor = await api.como("corretor");
	const imovel = await corretor.post("/api/imoveis", buildProperty());
	const { id } = checked(imovel, 201, propertyCreatedResponse).dados;
	for (const caminho of ["/imovel/novo", `/imovel/${id}/editar`]) {
		await page.goto(caminho);
		await expect(page.getByRole("textbox", { name: "Bairro", exact: true })).toBeVisible();
		await page
			.getByRole("link", { name: /^← Voltar/ })
			.first()
			.click();
		await expect(page).not.toHaveURL(new RegExp(`${caminho}$`));
	}
	await preencher(page, "João Pessoa");
	await page.getByRole("button", { name: "Salvar imóvel" }).click();
	await expect(page).toHaveURL(/\/imovel\/[0-9a-f-]{36}$/);
	await page.getByRole("link", { name: "Voltar aos imóveis" }).click();
	await expect(page).toHaveURL(/\/\?status=disponivel$/);
	expect(avisos).toEqual([]);
});
