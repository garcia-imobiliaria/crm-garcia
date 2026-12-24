import { contactWriteResponse } from "@crm/shared";
import { buildContact, checked, faker, NOME_COOKIE } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";
import { gravadorVisual } from "../support/gravador-visual";

import type { Locator, Page } from "@playwright/test";

import type { GravacaoVisual } from "@crm/testing";

/** Lista de contatos na API, buscada pelo servidor do painel. */
const API_CONTATOS = "/api/contatos";

/** Trechos da página Contatos que só pode receber quem tem permissão. */
const TRECHOS_PROTEGIDOS = [
	"RELACIONAMENTOS",
	"Nome, CPF/CNPJ, telefone ou e-mail",
	"no seu acesso",
];

/**
 * Menu lateral do painel.
 *
 * @param page - Página do teste.
 *
 * @returns A navegação principal.
 */
function menuLateral(page: Page): Locator {
	return page.getByRole("navigation", { name: "Navegação principal" });
}

/**
 * Cartões cinzas no lugar dos contatos que ainda não chegaram.
 *
 * @param page - Página do teste.
 *
 * @returns Os cartões do esqueleto.
 */
function esqueletos(page: Page): Locator {
	return page.getByRole("main").locator(".crm-esqueleto-contato");
}

/**
 * Confere que só os dados faltam: menu, título e filtros na tela, cartões em esqueleto.
 *
 * @param page - Página com a lista segura na API.
 */
async function esperarSoOsDadosFaltando(page: Page): Promise<void> {
	// No celular o menu fica atrás do botão; até a página ficar pronta, os dois estão no HTML.
	await expect(
		menuLateral(page)
			.or(page.getByRole("button", { name: "Abrir menu" }))
			.filter({ visible: true })
			.first(),
	).toBeVisible();
	await expect(page.getByRole("heading", { level: 1, name: "Contatos" })).toBeVisible();
	await expect(page.getByRole("searchbox", { name: "Buscar contato" })).toBeVisible();
	await expect(page.getByRole("combobox", { name: "Filtrar contatos" })).toBeVisible();
	await expect(page.getByRole("link", { name: /Novo contato/ })).toBeVisible();
	await expect(esqueletos(page).first()).toBeVisible();
	await expect(page.getByRole("status").filter({ hasText: "Carregando contatos…" })).toHaveCount(1);
	await expect(page.getByRole("main").getByRole("article")).toHaveCount(0);
}

/**
 * Onde estão, na tela, os filtros e o primeiro cartão (esqueleto ou contato).
 *
 * @param page - Página do teste.
 * @param cartao - O primeiro cartão.
 *
 * @returns A posição e a largura de cada um.
 */
async function posicoes(page: Page, cartao: Locator) {
	const medidas = [];
	for (const alvo of [page.getByRole("searchbox", { name: "Buscar contato" }), cartao]) {
		const caixa = await alvo.boundingBox();
		medidas.push([caixa?.x, caixa?.y, caixa?.width].map((valor) => Math.round(valor ?? -1)));
	}
	return medidas;
}

/**
 * Confere que os contatos ocuparam o lugar dos esqueletos.
 *
 * @param page - Página com a lista já liberada.
 */
async function esperarContatos(page: Page): Promise<void> {
	await expect(page.getByRole("main").getByRole("article").first()).toBeVisible();
	await expect(esqueletos(page)).toHaveCount(0);
	await expect(page.getByText(/^\d+ contato\(s\) no seu acesso\.$/)).toBeVisible();
}

/**
 * Pede Contatos como o navegador pede, sem seguir o redirecionamento da página.
 *
 * @param page - Página do teste, com a sessão de quem pede.
 * @param cabecalhos - Vazio para o HTML; `RSC` para a navegação pelo menu; com
 * `Next-Router-Prefetch`, para a prévia que o Next busca antes do clique.
 *
 * @returns A resposta e o corpo.
 */
async function pedirContatos(page: Page, cabecalhos: Record<string, string>) {
	const pedir = (caminho: string) =>
		page.request.get(caminho, { headers: cabecalhos, maxRedirects: 0 });
	let resposta = await pedir("/contatos");
	// Sem o código `_rsc` que o navegador calcula, o Next responde com o endereço completo.
	const { location = "" } = resposta.headers();
	if (location.startsWith("/contatos?_rsc")) resposta = await pedir(location);
	return { resposta, corpo: await resposta.text() };
}

/** Navegação no cliente e a prévia que a antecede. */
const PEDIDOS_DO_MENU = {
	navegacao: { RSC: "1" },
	previa: { "RSC": "1", "Next-Router-Prefetch": "1" },
};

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
	test(`abrir Contatos pelo endereço mostra título e filtros antes dos dados (${tela})`, async ({
		page,
		segurarNaApi,
	}) => {
		await entrar(page, "gerente");
		await page.setViewportSize({ width: largura, height: altura });
		const gravador = await gravadorVisual(page);
		const lista = await segurarNaApi(API_CONTATOS);
		// `goto` só termina com a página inteira: a conferência acontece enquanto ela carrega.
		const carregamento = gravador.gravar("/contatos", () => page.goto("/contatos"));
		await lista.chegou();
		await esperarSoOsDadosFaltando(page);
		const esperando = await posicoes(page, esqueletos(page).first());

		await lista.liberar();
		const gravacao = await carregamento;
		await esperarContatos(page);
		// O contato ocupa o lugar do esqueleto, e os filtros não saem do lugar.
		const contato = page.getByRole("main").getByRole("article").first();
		expect(await posicoes(page, contato)).toEqual(esperando);
		expect(deslocamento(gravacao)).toBeLessThan(0.1);
	});
}

test("abrir Contatos pelo menu mostra título e filtros antes dos dados", async ({
	page,
	segurarNaApi,
}) => {
	await entrar(page, "gerente");
	const gravador = await gravadorVisual(page);
	await page.goto("/contratos");
	const lista = await segurarNaApi(API_CONTATOS);
	const carregamento = gravador.gravar("/contatos", () =>
		menuLateral(page).getByRole("link", { name: "Contatos" }).click(),
	);
	await lista.chegou();
	await esperarSoOsDadosFaltando(page);

	await lista.liberar();
	const gravacao = await carregamento;
	await esperarContatos(page);
	expect(deslocamento(gravacao)).toBeLessThan(0.1);
});

test("filtrar, trocar de página e limpar mantêm o título e os filtros na tela", async ({
	page,
	api,
	segurarNaApi,
}) => {
	// Uma página tem 50 contatos; o prefixo único separa estes dos da semente.
	const prefixo = `Pagina ${faker.string.alpha(8)}`;
	const gerente = await api.como("gerente");
	await Promise.all(
		Array.from({ length: 51 }, async (_vazio, indice) =>
			checked(
				await gerente.post(
					"/api/contatos",
					buildContact({ nome: `${prefixo} ${String(indice + 1)}` }),
				),
				201,
				contactWriteResponse,
			),
		),
	);
	await entrar(page, "gerente");
	await page.goto("/contatos");
	const titulo = await page.getByRole("heading", { level: 1, name: "Contatos" }).elementHandle();
	const busca = page.getByRole("searchbox", { name: "Buscar contato" });
	const conferir = async (acao: () => Promise<void>, texto: string) => {
		const lista = await segurarNaApi(API_CONTATOS);
		await acao();
		await lista.chegou();
		await esperarSoOsDadosFaltando(page);
		await expect(busca).toHaveValue(texto);
		// O mesmo elemento, não uma cópia: a página não foi recarregada nem redesenhada.
		expect(await titulo.evaluate((elemento) => elemento.isConnected)).toBe(true);
		await lista.liberar();
		await esperarContatos(page);
	};

	await conferir(async () => {
		await busca.fill(prefixo);
		await page.getByRole("button", { name: "Filtrar" }).click();
	}, prefixo);
	await expect(page.getByText("51 contato(s) no seu acesso.")).toBeVisible();
	await expect(page.getByText("Página 1 de 2")).toBeVisible();

	await conferir(() => page.getByRole("link", { name: "Próxima" }).click(), prefixo);
	await expect(page.getByText("Página 2 de 2")).toBeVisible();
	await expect(page.getByRole("main").getByRole("article")).toHaveCount(1);

	await conferir(() => page.getByRole("link", { name: "Limpar filtros" }).click(), "");
	await expect(page.getByRole("link", { name: "Limpar filtros" })).toHaveCount(0);

	// Voltar usa o que o navegador já tem: os contatos aparecem sem nova espera.
	await page.goBack();
	await expect(page.getByText("Página 2 de 2")).toBeVisible();
	await expect(busca).toHaveValue(prefixo);
	expect(await titulo.evaluate((elemento) => elemento.isConnected)).toBe(true);
});

test("quem não tem permissão não recebe nem vê a página Contatos", async ({
	page,
	segurarNaApi,
}) => {
	await entrar(page, "marketing");
	const lista = await segurarNaApi(API_CONTATOS);
	for (const cabecalhos of [{}, PEDIDOS_DO_MENU.navegacao, PEDIDOS_DO_MENU.previa]) {
		const { resposta, corpo } = await pedirContatos(page, cabecalhos);
		expect(resposta.status()).toBe(200);
		for (const trecho of TRECHOS_PROTEGIDOS) expect(corpo).not.toContain(trecho);
	}

	// Anota se o título chegou a existir em algum momento antes do redirecionamento.
	await page.addInitScript(() => {
		new MutationObserver(() => {
			for (const titulo of Array.from(document.querySelectorAll("h1")))
				if (titulo.textContent.includes("Contatos")) sessionStorage.setItem("viu-contatos", "sim");
		}).observe(document, { childList: true, subtree: true });
	});
	await page.goto("/contatos");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
	await expect(
		page.getByRole("status").filter({ hasText: "Você não tem permissão para acessar" }),
	).toBeVisible();
	expect(await page.evaluate(() => sessionStorage.getItem("viu-contatos"))).toBeNull();
	// O papel é conferido antes: a API nem recebe o pedido da lista.
	expect(await lista.liberar()).toBe(0);
});

test("sem sessão, Contatos leva ao login sem enviar a página", async ({ page }) => {
	const { resposta, corpo } = await pedirContatos(page, {});
	expect(resposta.status()).toBe(307);
	expect(resposta.headers().location).toBe("/login");
	for (const trecho of TRECHOS_PROTEGIDOS) expect(corpo).not.toContain(trecho);
	await page.goto("/contatos");
	await expect(page).toHaveURL(/\/login$/);
});

test("a prévia que o menu busca de Contatos não leva dados nem título", async ({ page }) => {
	await entrar(page, "gerente");
	const navegacao = await pedirContatos(page, PEDIDOS_DO_MENU.navegacao);
	for (const trecho of TRECHOS_PROTEGIDOS) expect(navegacao.corpo).toContain(trecho);
	const previa = await pedirContatos(page, PEDIDOS_DO_MENU.previa);
	expect(previa.resposta.status()).toBe(200);
	for (const trecho of TRECHOS_PROTEGIDOS) expect(previa.corpo).not.toContain(trecho);
});

test("se a lista falha, a página de erro aparece e tentar de novo a carrega", async ({
	page,
	segurarNaApi,
}) => {
	await entrar(page, "gerente");
	const lista = await segurarNaApi(API_CONTATOS);
	await menuLateral(page).getByRole("link", { name: "Contatos" }).click();
	await lista.chegou();
	await lista.liberar(500);
	await expect(
		page.getByRole("heading", { level: 1, name: "Não foi possível carregar esta página" }),
	).toBeVisible();
	await expect(menuLateral(page)).toBeVisible();
	await page.getByRole("button", { name: "Tentar novamente" }).click();
	await esperarContatos(page);
	await expect(page.getByRole("heading", { level: 1, name: "Contatos" })).toBeVisible();
});

test("a sessão que acaba durante a busca leva ao login", async ({ page, segurarNaApi }) => {
	await entrar(page, "gerente");
	const lista = await segurarNaApi(API_CONTATOS);
	const abertura = page.goto("/contatos");
	await lista.chegou();
	await page.context().clearCookies({ name: NOME_COOKIE });
	await lista.liberar(401);
	await abertura;
	await expect(page).toHaveURL(/\/login$/);
});
