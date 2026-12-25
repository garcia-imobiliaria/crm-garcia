import { entrar, expect, test } from "../fixtures";
import { mapaLocal } from "../support/mapa-local";

import type { Page } from "@playwright/test";

/** Área que contém todos os imóveis da semente. */
const BRASIL = { north: 10, south: -40, east: 0, west: -80 };

/**
 * Abre uma seção pelo menu lateral, sem recarregar a página.
 *
 * @param page - Página do teste.
 * @param rotulo - Nome da seção no menu.
 */
async function abrirPeloMenu(page: Page, rotulo: string): Promise<void> {
	await page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: rotulo })
		.click();
}

/**
 * Segura as buscas da lista pela área visível do mapa até o teste liberar.
 *
 * @param page - Página do teste.
 * @param responder - O que fazer com a busca depois de liberada.
 *
 * @returns `chegou`, que espera a primeira busca, e `liberar`, que deixa todas seguirem.
 */
async function segurarBuscaDaRegiao(page: Page, responder: "seguir" | "falhar" = "seguir") {
	const pedido = Promise.withResolvers<undefined>();
	const liberacao = Promise.withResolvers<undefined>();
	await page.route(/\/api\/imoveis\?.*north=/, async (rota) => {
		pedido.resolve(undefined);
		await liberacao.promise;
		if (responder === "seguir") await rota.continue();
		else await rota.fulfill({ status: 500, json: { sucesso: false, mensagem: "Falha de teste" } });
	});
	return {
		chegou: pedido.promise,
		liberar: () => {
			liberacao.resolve(undefined);
		},
	};
}

test("os imóveis continuam na tela enquanto o mapa refaz a busca pela região", async ({ page }) => {
	await mapaLocal(page, { limites: BRASIL });
	// Entrar e `goto` esperam a rede acalmar; por isso a busca só é segura depois, pelo menu.
	await entrar(page, "gerente");
	await page.goto("/contatos");
	const busca = await segurarBuscaDaRegiao(page);
	await abrirPeloMenu(page, "Imóveis");
	await busca.chegou;
	const lista = page.getByRole("region", { name: "Imóveis encontrados" });
	await expect(lista).toHaveAttribute("aria-busy", "true");
	await expect(lista.getByRole("link")).toHaveCount(20);

	busca.liberar();
	await expect(lista).toHaveAttribute("aria-busy", "false");
	await expect(page.getByText(/imóveis nesta região/)).toBeVisible();
	await expect(lista.getByRole("link").first()).toBeVisible();
});

test("se a nova busca falha, os imóveis da busca anterior saem da lista", async ({ page }) => {
	await mapaLocal(page, { limites: BRASIL });
	// Entrar e `goto` esperam a rede acalmar; por isso a busca só é segura depois, pelo menu.
	await entrar(page, "gerente");
	await page.goto("/contatos");
	const busca = await segurarBuscaDaRegiao(page, "falhar");
	await abrirPeloMenu(page, "Imóveis");
	await busca.chegou;
	busca.liberar();
	const lista = page.getByRole("region", { name: "Imóveis encontrados" });
	await expect(lista.getByRole("alert")).toBeVisible();
	await expect(lista.getByRole("link")).toHaveCount(0);
});

for (const { tema, fundo } of [
	{ tema: "dark", fundo: "rgb(24, 26, 22)" },
	{ tema: "light", fundo: "rgb(230, 236, 226)" },
] as const) {
	test(`o mapa usa o fundo do painel até as imagens chegarem (${tema})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: tema });
		await mapaLocal(page);
		await entrar(page, "gerente");
		await expect(page.locator("[data-mapa-local]")).toHaveCSS("background-color", fundo);
	});
}

for (const { rotulo, caminho } of [
	{ rotulo: "Imóveis", caminho: "/" },
	{ rotulo: "Arquivo", caminho: "/arquivo" },
]) {
	test(`${rotulo} mostra o desenho da página enquanto os dados não chegam`, async ({ page }) => {
		await mapaLocal(page);
		await entrar(page, "gerente");
		await abrirPeloMenu(page, "Contatos");
		await expect(page.getByRole("heading", { level: 1, name: "Contatos" })).toBeVisible();

		const liberacao = Promise.withResolvers<undefined>();
		await page.route(
			(url) => url.pathname === caminho,
			async (rota) => {
				const cabecalhos = rota.request().headers();
				const antecipado = Object.keys(cabecalhos).some((nome) => nome.endsWith("-prefetch"));
				if (!antecipado) await liberacao.promise;
				await rota.continue();
			},
		);
		await abrirPeloMenu(page, rotulo);
		const principal = page.getByRole("main");
		await expect(principal.getByRole("status")).toHaveText("Carregando imóveis…");
		await expect(principal).toHaveAttribute("aria-busy", "true");
		await expect(principal.locator(".crm-esqueleto-cartao").first()).toBeVisible();
		const mapa = principal.locator(".crm-map-pane");
		const antes = await mapa.boundingBox();

		liberacao.resolve(undefined);
		await expect(page.getByRole("heading", { level: 1, name: rotulo })).toBeVisible();
		await expect(principal.locator(".crm-esqueleto-cartao")).toHaveCount(0);
		const depois = await mapa.boundingBox();
		// O mapa ocupa o mesmo lugar: a página não pula quando os dados chegam.
		expect(Math.abs((depois?.y ?? 0) - (antes?.y ?? 0))).toBeLessThanOrEqual(1);
		expect(Math.abs((depois?.x ?? 0) - (antes?.x ?? 0))).toBeLessThanOrEqual(1);
	});
}

test("abrir pelo endereço já desenha o carregamento ao lado do menu", async ({
	page,
	segurarNaApi,
}) => {
	await mapaLocal(page);
	await entrar(page, "gerente");
	const lista = await segurarNaApi("/api/imoveis");
	const abertura = page.goto("/");
	await lista.chegou();
	const principal = page.getByRole("main");
	await expect(principal.getByRole("status")).toHaveText("Carregando imóveis…");
	const esperando = await principal.boundingBox();

	await lista.liberar();
	await abertura;
	await expect(principal.locator(".crm-esqueleto-cartao")).toHaveCount(0);
	const pronta = await principal.boundingBox();
	expect(esperando?.x).toBe(pronta?.x);
});

test("um toque no menu no instante em que a lista aparece abre a página escolhida", async ({
	page,
}) => {
	await mapaLocal(page, { limites: BRASIL });
	await entrar(page, "gerente");
	// Conexão lenta: Contatos não chegou adiantado e demora a responder ao toque.
	const contatos = Promise.withResolvers<undefined>();
	await page.route(/\/contatos\?.*_rsc=/, async (rota) => {
		await contatos.promise;
		await rota.continue();
	});
	// O código da lista espera o menu responder.
	const lista = Promise.withResolvers<undefined>();
	await page.route(/\/_next\/static\/.*\.js/, async (rota) => {
		const resposta = await rota.fetch();
		const codigo = await resposta.text();
		if (codigo.includes("crm-arquivo-retorno")) await lista.promise;
		await rota.fulfill({ response: resposta, body: codigo });
	});
	// A lista guarda onde está assim que aparece; o toque acontece nesse instante.
	await page.addInitScript(() => {
		const guardar = sessionStorage.setItem.bind(sessionStorage);
		const guardarLocal = localStorage.setItem.bind(localStorage);
		let tocou = false;
		Storage.prototype.setItem = function (chave: string, valor: string) {
			if (this === sessionStorage) guardar(chave, valor);
			else guardarLocal(chave, valor);
			if (chave !== "crm-catalogo-retorno" || tocou) return;
			tocou = true;
			document.querySelector<HTMLElement>('nav a[href="/contatos"]')?.click();
			document.documentElement.dataset.tocou = "sim";
		};
	});
	// `goto` esperaria a rede acalmar, o que não acontece com o código seguro.
	await page.reload({ waitUntil: "commit" });
	await expect(async () => {
		await page.getByRole("button", { name: "Recolher menu lateral" }).click({ timeout: 1000 });
		await expect(page.getByRole("button", { name: "Expandir menu lateral" })).toBeVisible({
			timeout: 500,
		});
	}).toPass();
	lista.resolve(undefined);
	await expect(page.locator("html")).toHaveAttribute("data-tocou", "sim");
	contatos.resolve(undefined);
	await expect(page.getByRole("heading", { level: 1, name: "Contatos" })).toBeVisible();
	await expect(page).toHaveURL(/\/contatos$/);
});
