import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker, png } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";
import { gravadorVisual } from "../support/gravador-visual";
import { mapaLocal } from "../support/mapa-local";

import type { Locator, Page } from "@playwright/test";

import type { GravacaoVisual } from "@crm/testing";

import type { Api } from "../fixtures";

/**
 * Imóvel com foto, com um título que nenhum outro tem.
 *
 * @param api - API do teste.
 *
 * @returns O id, o título e o código.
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
	return { id: dados.id, titulo, codigo: dados.codigo_referencia ?? "" };
}

/**
 * Aviso de carregamento da página do imóvel.
 *
 * @param page - Página do teste.
 *
 * @returns O texto que os leitores de tela recebem.
 */
function aviso(page: Page): Locator {
	return page.getByRole("status").filter({ hasText: "Carregando imóvel…" });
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
 * Confere que o contorno está na tela e que nada do imóvel chegou.
 *
 * @param page - Página com o imóvel seguro na API.
 * @param titulo - Título do imóvel.
 */
async function esperarContorno(page: Page, titulo: string): Promise<void> {
	await expect(barras(page).first()).toBeVisible();
	await expect(aviso(page)).toHaveCount(1);
	await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0);
	await expect(page.getByText(titulo)).toHaveCount(0);
	// O contorno é o mesmo para qualquer perfil e não se pode usar.
	await expect(page.getByRole("main").getByRole("link")).toHaveCount(0);
	await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
}

/**
 * Confere que a página do imóvel ocupou o lugar do contorno.
 *
 * @param page - Página já liberada.
 * @param titulo - Título do imóvel.
 */
async function esperarImovel(page: Page, titulo: string): Promise<void> {
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	await expect(barras(page)).toHaveCount(0);
	await expect(aviso(page)).toHaveCount(0);
}

/**
 * Onde estão, na tela, o voltar e a foto.
 *
 * @param page - Página do teste.
 *
 * @returns A posição e o tamanho de cada um.
 */
async function posicoes(page: Page) {
	const medidas = [];
	for (const seletor of [".crm-back-button", ".crm-hero-gallery"]) {
		const caixa = await page.getByRole("main").locator(seletor).boundingBox();
		medidas.push(
			[caixa?.x, caixa?.y, caixa?.width, caixa?.height].map((valor) => Math.round(valor ?? -1)),
		);
	}
	return medidas;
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
	test(`abrir a página do imóvel mostra o contorno antes dos dados (${tela})`, async ({
		page,
		api,
		segurarNaApi,
	}) => {
		const imovel = await criarImovel(api);
		await entrar(page, "gerente");
		await page.setViewportSize({ width: largura, height: altura });
		const gravador = await gravadorVisual(page);
		const caminho = `/imovel/${imovel.id}`;
		const pedido = await segurarNaApi(`/api/imoveis/${imovel.id}`);
		const carregamento = gravador.gravar(caminho, () => page.goto(caminho));
		await pedido.chegou();
		await esperarContorno(page, imovel.titulo);
		const esperando = await posicoes(page);

		await pedido.liberar();
		const gravacao = await carregamento;
		await esperarImovel(page, imovel.titulo);
		expect(await posicoes(page)).toEqual(esperando);
		expect(deslocamento(gravacao)).toBeLessThan(0.1);
	});
}

test("abrir um imóvel pela lista mostra o contorno antes dos dados", async ({
	page,
	api,
	segurarNaApi,
}) => {
	const imovel = await criarImovel(api);
	await mapaLocal(page, { limites: { north: 10, south: -40, east: 0, west: -80 } });
	await entrar(page, "gerente");
	const gravador = await gravadorVisual(page);
	await page.goto(`/?busca=${encodeURIComponent(imovel.codigo)}`);
	const cartao = page
		.getByRole("region", { name: "Imóveis encontrados" })
		.getByRole("link", { name: new RegExp(imovel.titulo) });
	await expect(cartao).toBeVisible();
	const pedido = await segurarNaApi(`/api/imoveis/${imovel.id}`);
	const carregamento = gravador.gravar(`/imovel/${imovel.id}`, () => cartao.click());
	await pedido.chegou();
	await esperarContorno(page, imovel.titulo);

	await pedido.liberar();
	const gravacao = await carregamento;
	await esperarImovel(page, imovel.titulo);
	expect(deslocamento(gravacao)).toBeLessThan(0.1);
});

test("o contorno da página do imóvel é acessível", async ({ page, api, segurarNaApi }) => {
	const imovel = await criarImovel(api);
	await entrar(page, "gerente");
	for (const tema of ["light", "dark"] as const) {
		await page.emulateMedia({ colorScheme: tema });
		const pedido = await segurarNaApi(`/api/imoveis/${imovel.id}`);
		const abertura = page.goto(`/imovel/${imovel.id}`);
		await pedido.chegou();
		await esperarContorno(page, imovel.titulo);
		await expectAccessible(page);
		await pedido.liberar();
		await abertura;
		await esperarImovel(page, imovel.titulo);
	}
});

for (const { destino, link, titulo } of [
	{ destino: "editar", link: "Editar cadastro", titulo: "Editar imóvel" },
	{ destino: "midia", link: /Editar mídia/, titulo: "Editar mídia" },
]) {
	test(`${destino} não mostra o contorno da página do imóvel`, async ({
		page,
		api,
		segurarNaApi,
	}) => {
		const imovel = await criarImovel(api);
		await entrar(page, "gerente");
		const caminho = `/imovel/${imovel.id}`;
		const conferir = async (abrir: () => Promise<unknown>, esperando: Locator) => {
			const pedido = await segurarNaApi(`/api/imoveis/${imovel.id}`);
			const abertura = abrir();
			await pedido.chegou();
			await expect(esperando).toBeVisible();
			await expect(barras(page)).toHaveCount(0);
			await expect(aviso(page)).toHaveCount(0);
			await pedido.liberar();
			await abertura;
			await expect(page.getByRole("heading", { name: titulo }).first()).toBeVisible();
		};

		// Pelo endereço, o aviso genérico do painel.
		await conferir(
			() => page.goto(`${caminho}/${destino}`),
			page.getByRole("status").filter({ hasText: /^Carregando…$/ }),
		);
		// Pelo link, a página anterior fica na tela até a nova chegar.
		await page.goto(caminho);
		await conferir(
			() => page.getByRole("link", { name: link }).click(),
			page.getByRole("heading", { level: 1, name: imovel.titulo }),
		);
	});
}

test("um imóvel que não existe mostra a página não encontrada", async ({ page }) => {
	await entrar(page, "gerente");
	for (const id of ["00000000-0000-4000-8000-000000000000", "nao-e-um-id"]) {
		await page.goto(`/imovel/${id}`);
		await expect(
			page.getByRole("heading", { name: "Página ou imóvel não encontrado" }),
		).toBeVisible();
		await expect(barras(page)).toHaveCount(0);
		await expect(aviso(page)).toHaveCount(0);
	}
});

test("a prévia que o Next busca de um imóvel não leva os dados dele", async ({ page, api }) => {
	const imovel = await criarImovel(api);
	await entrar(page, "gerente");
	const pedir = async (cabecalhos: Record<string, string>) => {
		const caminho = `/imovel/${imovel.id}`;
		const primeira = await page.request.get(caminho, { headers: cabecalhos, maxRedirects: 0 });
		// Sem o código `_rsc` que o navegador calcula, o Next responde com o endereço completo.
		const { location } = primeira.headers();
		const resposta =
			location ? await page.request.get(location, { headers: cabecalhos }) : primeira;
		expect(resposta.status()).toBe(200);
		return resposta.text();
	};
	expect(await pedir({ RSC: "1" })).toContain(imovel.titulo);
	const previa = await pedir({ "RSC": "1", "Next-Router-Prefetch": "1" });
	expect(previa).not.toContain(imovel.titulo);
	expect(previa).not.toContain(imovel.codigo);
});
