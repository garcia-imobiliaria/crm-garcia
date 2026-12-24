import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";
import { gravadorVisual } from "../support/gravador-visual";

import type { Locator, Page } from "@playwright/test";

import type { GravacaoVisual } from "@crm/testing";

import type { Api } from "../fixtures";

/** Lista de contratos na API, buscada pelo servidor do painel. */
const API_CONTRATOS = "/api/contratos";

/** Trechos da página Contratos que só pode receber quem tem permissão. */
const TRECHOS_PROTEGIDOS = ["DOCUMENTOS", "Voltar às modalidades", "Contrato externo"];

const LOCACAO = "/contratos?modalidade=locacao";

/**
 * Contrato de locação externo, num imóvel só dele.
 *
 * @param api - API do teste.
 *
 * @returns O id e o título.
 */
async function criarContrato(api: Api) {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ finalidade: "aluguel" })),
		201,
		propertyCreatedResponse,
	).dados;
	const partes = [];
	for (const papel of ["Locador", "Inquilino"]) {
		const nome = `${papel} ${faker.string.alpha(8)}`;
		const { dados } = checked(
			await gerente.post("/api/contatos", buildContact({ nome })),
			201,
			contactWriteResponse,
		);
		partes.push({ contato_id: dados.id, nome, tipo_pessoa: "fisica" });
	}
	const titulo = `Contrato ${faker.string.alpha(8)}`;
	const ano = new Date().getFullYear();
	const { dados } = checked(
		await gerente.post(API_CONTRATOS, {
			dados: {
				externo: true,
				modalidade: "locacao",
				titulo,
				imovel_id: imovel.id,
				aluguel: "1500.00",
				inicio: `${String(ano)}-01-01`,
				fim: `${String(ano + 1)}-12-31`,
				locadores: [partes[0]],
				locatarios: [partes[1]],
				com_administracao: false,
			},
		}),
		201,
		agreementWriteResponse,
	);
	return { id: dados.id, titulo };
}

/**
 * Barras cinzas no lugar da lista.
 *
 * @param page - Página do teste.
 *
 * @returns As barras na área da página.
 */
function barras(page: Page): Locator {
	return page.getByRole("main").locator(".crm-esqueleto");
}

/**
 * Lista de contratos pronta.
 *
 * @param page - Página do teste.
 *
 * @returns A lista, ausente enquanto só o contorno está na tela.
 */
function listaDeContratos(page: Page): Locator {
	return page.getByRole("complementary", { name: "Lista de contratos" });
}

/**
 * Confere que só a lista falta: título, voltar e botões na tela.
 *
 * @param page - Página com a lista segura na API.
 */
async function esperarSoAListaFaltando(page: Page): Promise<void> {
	await expect(page.getByRole("heading", { level: 1, name: "Contratos · Locação" })).toBeVisible();
	await expect(page.getByRole("link", { name: "← Voltar às modalidades" })).toBeVisible();
	await expect(page.getByRole("link", { name: "Configuração padrão" })).toBeVisible();
	await expect(page.getByRole("link", { name: "+ Contrato externo" })).toBeVisible();
	await expect(page.getByRole("link", { name: "+ Novo contrato" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Download" })).toBeVisible();
	await expect(barras(page).first()).toBeVisible();
	await expect(page.getByRole("status").filter({ hasText: "Carregando contratos…" })).toHaveCount(
		1,
	);
	await expect(listaDeContratos(page)).toHaveCount(0);
}

/**
 * Confere que a lista ocupou o lugar do contorno.
 *
 * @param page - Página já liberada.
 */
async function esperarLista(page: Page): Promise<void> {
	await expect(listaDeContratos(page)).toBeVisible();
	await expect(barras(page)).toHaveCount(0);
}

/**
 * Onde estão, na tela, o título e a lista (contorno ou pronta).
 *
 * @param page - Página do teste.
 *
 * @returns A posição e a largura de cada um.
 */
async function posicoes(page: Page) {
	const medidas = [];
	for (const seletor of ["h1", ".crm-agreements-toolbar", ".crm-agreements-list"]) {
		const caixa = await page.getByRole("main").locator(seletor).boundingBox();
		medidas.push([caixa?.x, caixa?.y, caixa?.width].map((valor) => Math.round(valor ?? -1)));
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

/**
 * Pede Contratos como o navegador pede, sem seguir o redirecionamento da página.
 *
 * @param page - Página do teste, com a sessão de quem pede.
 * @param cabecalhos - Vazio para o HTML; `RSC` para a navegação pelo menu; com
 * `Next-Router-Prefetch`, para a prévia que o Next busca antes do clique.
 *
 * @returns A resposta e o corpo.
 */
async function pedirContratos(page: Page, cabecalhos: Record<string, string>) {
	const pedir = (caminho: string) =>
		page.request.get(caminho, { headers: cabecalhos, maxRedirects: 0 });
	let resposta = await pedir(LOCACAO);
	// Sem o código `_rsc` que o navegador calcula, o Next responde com o endereço completo.
	const { location = "" } = resposta.headers();
	if (location.includes("_rsc")) resposta = await pedir(location);
	return { resposta, corpo: await resposta.text() };
}

/** Navegação no cliente e a prévia que a antecede. */
const PEDIDOS_DO_MENU = {
	navegacao: { RSC: "1" },
	previa: { "RSC": "1", "Next-Router-Prefetch": "1" },
};

for (const { tela, largura, altura } of [
	{ tela: "computador", largura: 1280, altura: 800 },
	{ tela: "celular", largura: 390, altura: 844 },
]) {
	test(`abrir os contratos pelo endereço mostra título e botões antes da lista (${tela})`, async ({
		page,
		api,
		segurarNaApi,
	}) => {
		await criarContrato(api);
		await entrar(page, "gerente");
		await page.setViewportSize({ width: largura, height: altura });
		const gravador = await gravadorVisual(page);
		const lista = await segurarNaApi(API_CONTRATOS);
		const carregamento = gravador.gravar("/contratos", () => page.goto(LOCACAO));
		await lista.chegou();
		await esperarSoAListaFaltando(page);
		const esperando = await posicoes(page);

		await lista.liberar();
		const gravacao = await carregamento;
		await esperarLista(page);
		await expect(listaDeContratos(page).getByRole("button").first()).toBeVisible();
		await expect(page.getByText("Nenhum contrato selecionado", { exact: true })).toBeVisible();
		expect(await posicoes(page)).toEqual(esperando);
		expect(deslocamento(gravacao)).toBeLessThan(0.1);
	});
}

test("escolher a modalidade mostra título e botões antes da lista", async ({
	page,
	api,
	segurarNaApi,
}) => {
	await criarContrato(api);
	await entrar(page, "gerente");
	const gravador = await gravadorVisual(page);
	await page.goto("/contratos");
	const lista = await segurarNaApi(API_CONTRATOS);
	const carregamento = gravador.gravar("/contratos", () =>
		page.getByRole("link", { name: /^Locação/ }).click(),
	);
	await lista.chegou();
	await esperarSoAListaFaltando(page);

	await lista.liberar();
	const gravacao = await carregamento;
	await esperarLista(page);
	expect(deslocamento(gravacao)).toBeLessThan(0.1);
});

test("o contrato do endereço abre depois do contorno", async ({ page, api, segurarNaApi }) => {
	const contrato = await criarContrato(api);
	await entrar(page, "gerente");
	const gravador = await gravadorVisual(page);
	const detalhe = await segurarNaApi(`${API_CONTRATOS}/${contrato.id}`);
	const carregamento = gravador.gravar("/contratos", () =>
		page.goto(`${LOCACAO}&contrato=${contrato.id}&vistoriaPendente=1`),
	);
	await detalhe.chegou();
	await esperarSoAListaFaltando(page);
	await expect(page.getByText(contrato.titulo)).toHaveCount(0);
	await expect(page.getByText(/Características enviadas para aprovação/)).toBeVisible();

	await detalhe.liberar();
	const gravacao = await carregamento;
	await esperarLista(page);
	await expect(page.getByRole("heading", { level: 2, name: contrato.titulo })).toBeVisible();
	await expect(listaDeContratos(page).getByRole("button", { pressed: true })).toHaveCount(1);
	expect(deslocamento(gravacao)).toBeLessThan(0.1);
});

test("contrato ou modalidade que não existem não selecionam nada", async ({ page }) => {
	await entrar(page, "gerente");
	for (const contrato of ["00000000-0000-4000-8000-000000000000", "nao-e-um-id"]) {
		await page.goto(`${LOCACAO}&contrato=${contrato}`);
		await esperarLista(page);
		await expect(page.getByText("Nenhum contrato selecionado", { exact: true })).toBeVisible();
	}
	await page.goto("/contratos?modalidade=nao-existe");
	await expect(page.getByRole("heading", { level: 1, name: "Contratos" })).toBeVisible();
	await expect(page.getByRole("link", { name: /^Temporada/ })).toBeVisible();
	await expect(barras(page)).toHaveCount(0);
});

test("o contorno da lista de contratos é acessível", async ({ page, segurarNaApi }) => {
	await entrar(page, "gerente");
	for (const tema of ["light", "dark"] as const) {
		await page.emulateMedia({ colorScheme: tema });
		const lista = await segurarNaApi(API_CONTRATOS);
		const abertura = page.goto(LOCACAO);
		await lista.chegou();
		await esperarSoAListaFaltando(page);
		await expectAccessible(page);
		await lista.liberar();
		await abertura;
		await esperarLista(page);
	}
});

test("quem não tem permissão não recebe nem vê a página Contratos", async ({
	page,
	segurarNaApi,
}) => {
	await entrar(page, "marketing");
	const lista = await segurarNaApi(API_CONTRATOS);
	for (const cabecalhos of [{}, PEDIDOS_DO_MENU.navegacao, PEDIDOS_DO_MENU.previa]) {
		const { resposta, corpo } = await pedirContratos(page, cabecalhos);
		expect(resposta.status()).toBe(200);
		for (const trecho of TRECHOS_PROTEGIDOS) expect(corpo).not.toContain(trecho);
	}

	// Anota se o título chegou a existir em algum momento antes do redirecionamento.
	await page.addInitScript(() => {
		new MutationObserver(() => {
			for (const titulo of Array.from(document.querySelectorAll("h1")))
				if (titulo.textContent.includes("Contratos"))
					sessionStorage.setItem("viu-contratos", "sim");
		}).observe(document, { childList: true, subtree: true });
	});
	await page.goto(LOCACAO);
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
	await expect(
		page.getByRole("status").filter({ hasText: "Você não tem permissão para acessar" }),
	).toBeVisible();
	expect(await page.evaluate(() => sessionStorage.getItem("viu-contratos"))).toBeNull();
	// O papel é conferido antes: a API nem recebe o pedido da lista.
	expect(await lista.liberar()).toBe(0);
});

test("a prévia que o Next busca de Contratos não leva dados nem título", async ({ page }) => {
	await entrar(page, "gerente");
	const navegacao = await pedirContratos(page, PEDIDOS_DO_MENU.navegacao);
	for (const trecho of TRECHOS_PROTEGIDOS) expect(navegacao.corpo).toContain(trecho);
	const previa = await pedirContratos(page, PEDIDOS_DO_MENU.previa);
	expect(previa.resposta.status()).toBe(200);
	for (const trecho of TRECHOS_PROTEGIDOS) expect(previa.corpo).not.toContain(trecho);
});
