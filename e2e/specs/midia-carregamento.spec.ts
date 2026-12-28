import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker, png } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";
import { gravadorVisual } from "../support/gravador-visual";

import type { Locator, Page } from "@playwright/test";

import type { GravacaoVisual } from "@crm/testing";

import type { Api } from "../fixtures";

/**
 * Imóvel com uma foto e um título que nenhum outro tem.
 *
 * @param api - API do teste.
 *
 * @returns O id e o título.
 */
async function criarImovel(api: Api) {
	const gerente = await api.como("gerente");
	const titulo = `Casa ${faker.string.alpha(10)}`;
	const { dados } = checked(
		await gerente.post("/api/imoveis", buildProperty({ titulo, tipo_imovel: "casa" })),
		201,
		propertyCreatedResponse,
	);
	expect((await gerente.upload(`/api/imoveis/${dados.id}/fotos`, png(), "image/png")).status).toBe(
		201,
	);
	return { id: dados.id, titulo };
}

/**
 * Aviso de carregamento da galeria.
 *
 * @param page - Página do teste.
 *
 * @returns O texto que os leitores de tela recebem.
 */
function aviso(page: Page): Locator {
	return page.getByRole("status").filter({ hasText: "Carregando fotos…" });
}

/**
 * Barras cinzas no lugar do conteúdo.
 *
 * @param page - Página do teste.
 *
 * @returns As barras na área da página.
 */
function barras(page: Page): Locator {
	return page.getByRole("main").locator(".crm-esqueleto");
}

/**
 * Confere que o título está na tela e só as fotos faltam.
 *
 * @param page - Página com o imóvel seguro na API.
 * @param titulo - Título do imóvel.
 */
async function esperarContorno(page: Page, titulo: string): Promise<void> {
	await expect(page.getByRole("heading", { level: 1, name: "Editar mídia" })).toBeVisible();
	await expect(page.getByRole("link", { name: "← Voltar ao imóvel" })).toBeVisible();
	await expect(barras(page).first()).toBeVisible();
	await expect(aviso(page)).toHaveCount(1);
	await expect(page.getByText(titulo)).toHaveCount(0);
	// O contorno não se pode usar nem é lido como conteúdo.
	await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveCount(0);
	await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
	await expect(page.getByRole("main").getByRole("checkbox")).toHaveCount(0);
}

/**
 * Confere que a galeria ocupou o lugar do contorno.
 *
 * @param page - Página já liberada.
 * @param titulo - Título do imóvel.
 */
async function esperarGaleria(page: Page, titulo: string): Promise<void> {
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (1)" })).toBeVisible();
	await expect(page.getByRole("main").getByText(titulo, { exact: true })).toBeVisible();
	await expect(barras(page)).toHaveCount(0);
	await expect(aviso(page)).toHaveCount(0);
}

/**
 * Onde estão, na tela, o título da página e o quadro da galeria. Do título só o canto: a largura
 * dele acompanha o texto da linha de baixo.
 *
 * @param page - Página do teste.
 *
 * @returns A posição do título e a posição e a largura da galeria.
 */
async function posicoes(page: Page) {
	const principal = page.getByRole("main");
	const titulo = await principal.locator("h1").boundingBox();
	const galeria = await principal.locator("section").boundingBox();
	return [titulo?.x, titulo?.y, galeria?.x, galeria?.y, galeria?.width].map((valor) =>
		Math.round(valor ?? -1),
	);
}

/**
 * Soma dos deslocamentos de um carregamento (o CLS), também anotada no relatório.
 *
 * @param gravacao - Gravação do carregamento.
 *
 * @returns A soma.
 */
function deslocamento(gravacao: GravacaoVisual): number {
	const total = gravacao.deslocamentos.reduce((soma, { valor }) => soma + valor, 0);
	test.info().annotations.push({ type: "deslocamento", description: total.toFixed(4) });
	return total;
}

for (const { tela, largura, altura } of [
	{ tela: "computador", largura: 1280, altura: 800 },
	{ tela: "celular", largura: 390, altura: 844 },
]) {
	test(`abrir a mídia mostra o título e o contorno antes das fotos (${tela})`, async ({
		page,
		api,
		segurarNaApi,
	}) => {
		const imovel = await criarImovel(api);
		await entrar(page, "gerente");
		await page.setViewportSize({ width: largura, height: altura });
		const gravador = await gravadorVisual(page);
		const caminho = `/imovel/${imovel.id}/midia`;
		const pedido = await segurarNaApi(`/api/imoveis/${imovel.id}`);
		const carregamento = gravador.gravar(caminho, () => page.goto(caminho));
		await pedido.chegou();
		await esperarContorno(page, imovel.titulo);
		const esperando = await posicoes(page);

		await pedido.liberar();
		const gravacao = await carregamento;
		await esperarGaleria(page, imovel.titulo);
		expect(await posicoes(page)).toEqual(esperando);
		expect(deslocamento(gravacao)).toBeLessThan(0.1);
	});
}

test("abrir a mídia pela página do imóvel mostra o contorno antes das fotos", async ({
	page,
	api,
	segurarNaApi,
}) => {
	const imovel = await criarImovel(api);
	await entrar(page, "gerente");
	const gravador = await gravadorVisual(page);
	await page.goto(`/imovel/${imovel.id}`);
	const link = page.getByRole("link", { name: /Editar mídia/ });
	await expect(link).toBeVisible();
	const pedido = await segurarNaApi(`/api/imoveis/${imovel.id}`);
	const carregamento = gravador.gravar(`/imovel/${imovel.id}/midia`, () => link.click());
	await pedido.chegou();
	await esperarContorno(page, imovel.titulo);

	await pedido.liberar();
	const gravacao = await carregamento;
	await esperarGaleria(page, imovel.titulo);
	expect(deslocamento(gravacao)).toBeLessThan(0.1);
});

test("o contorno da mídia é acessível", async ({ page, api, segurarNaApi }) => {
	const imovel = await criarImovel(api);
	await entrar(page, "gerente");
	for (const tema of ["light", "dark"] as const) {
		await page.emulateMedia({ colorScheme: tema });
		const pedido = await segurarNaApi(`/api/imoveis/${imovel.id}`);
		const abertura = page.goto(`/imovel/${imovel.id}/midia`);
		await pedido.chegou();
		await esperarContorno(page, imovel.titulo);
		await expectAccessible(page);
		await pedido.liberar();
		await abertura;
		await esperarGaleria(page, imovel.titulo);
	}
});

test("a mídia de um imóvel que não existe mostra a página não encontrada", async ({ page }) => {
	await entrar(page, "gerente");
	for (const id of ["00000000-0000-4000-8000-000000000000", "nao-e-um-id"]) {
		await page.goto(`/imovel/${id}/midia`);
		await expect(
			page.getByRole("heading", { name: "Página ou imóvel não encontrado" }),
		).toBeVisible();
		await expect(barras(page)).toHaveCount(0);
		await expect(aviso(page)).toHaveCount(0);
	}
});
