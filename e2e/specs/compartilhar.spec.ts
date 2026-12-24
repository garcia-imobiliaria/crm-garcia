import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

import type { Api } from "../fixtures";

/** O que o `navigator.share` falso recebeu. */
declare global {
	interface Window {
		compartilhados?: ShareData[];
	}
}

/**
 * A property on the site whose title has WhatsApp formatting characters.
 *
 * @param api - Test API.
 *
 * @returns The property and the message a client should get about it.
 */
async function criarImovel(api: Api) {
	const gerente = await api.como("gerente");
	const marca = faker.string.alpha({ length: 10, casing: "lower" });
	const { dados } = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({
				titulo: `Casa *nova* ${marca}`,
				bairro: "Manaíra",
				cidade: "João Pessoa",
				status: "disponivel",
			}),
			publicado_site: true,
			visivel_corretores: true,
		}),
		201,
		propertyCreatedResponse,
	);
	const mensagem = (link: string) =>
		`Olá! Veja este imóvel da Garcia:\n*Casa ∗nova∗ ${marca}*\nManaíra, João Pessoa\n${link}`;
	return { id: dados.id, mensagem };
}

/**
 * Replaces the browser's share sheet with one that records what it receives.
 *
 * @param page - Test page, before it navigates.
 * @param falha - Name of the error the fake sheet rejects with.
 */
async function folhaDeCompartilhamento(page: Page, falha?: string) {
	await page.addInitScript((nome) => {
		window.compartilhados = [];
		Object.defineProperty(navigator, "share", {
			configurable: true,
			value: (dados: ShareData) => {
				window.compartilhados?.push(dados);
				return nome ? Promise.reject(new DOMException("", nome)) : Promise.resolve();
			},
		});
	}, falha);
}

const botaoDoTopo = (page: Page) =>
	page.getByRole("button", { name: "Compartilhar", exact: true }).first();
const secaoDoSite = (page: Page) => page.getByRole("region", { name: "Imóvel no site" });

test("no computador, o menu oferece o WhatsApp com o texto e copia só o link", async ({
	page,
	context,
	baseURL,
	api,
}) => {
	const { id, mensagem } = await criarImovel(api);
	const link = `${baseURL ?? ""}/site/imovel/${id}`;
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	// Mesmo com a folha de compartilhamento do sistema, o computador mostra o menu.
	await folhaDeCompartilhamento(page);
	await entrar(page, "corretor");
	await page.goto(`/imovel/${id}`);

	// Perto do título, sem rolar a ficha até o fim.
	const titulo = await page.getByRole("heading", { level: 1 }).boundingBox();
	const botao = await botaoDoTopo(page).boundingBox();
	if (!titulo || !botao) throw new Error("título ou botão fora da página");
	expect(Math.abs(botao.y - titulo.y)).toBeLessThan(120);

	await botaoDoTopo(page).click();
	const whatsapp = page.getByRole("menuitem", { name: "WhatsApp" });
	await expect(whatsapp).toHaveAttribute("target", "_blank");
	const endereco = new URL((await whatsapp.getAttribute("href")) ?? "");
	expect(endereco.origin + endereco.pathname).toBe("https://wa.me/");
	expect(endereco.searchParams.get("text")).toBe(mensagem(link));

	await page.getByRole("menuitem", { name: "Copiar link" }).click();
	await expect(page.getByRole("status").filter({ hasText: "Link copiado!" })).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
	expect(await page.evaluate(() => window.compartilhados)).toEqual([]);

	// No fim da ficha, o mesmo botão no lugar de "Copiar link".
	const secao = secaoDoSite(page);
	await expect(secao.getByRole("link", { name: /Abrir no site/ })).toBeVisible();
	await expect(secao.getByRole("button", { name: "Copiar link" })).toHaveCount(0);
	await secao.getByRole("button", { name: "Compartilhar" }).click();
	await expect(page.getByRole("menuitem", { name: "WhatsApp" })).toBeVisible();
});

test("se a área de transferência recusa, a ficha diz como copiar o endereço", async ({
	page,
	api,
}) => {
	const { id } = await criarImovel(api);
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText: () => Promise.reject(new DOMException("", "NotAllowedError")) },
		});
	});
	await entrar(page, "corretor");
	await page.goto(`/imovel/${id}`);
	await botaoDoTopo(page).click();
	await page.getByRole("menuitem", { name: "Copiar link" }).click();
	await expect(page.getByText(/Não foi possível copiar automaticamente/)).toBeVisible();
});

test.describe("no celular", () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

	test("um toque abre o compartilhamento do aparelho, com o link uma vez só", async ({
		page,
		baseURL,
		api,
	}) => {
		const { id, mensagem } = await criarImovel(api);
		await folhaDeCompartilhamento(page);
		await entrar(page, "corretor");
		await page.goto(`/imovel/${id}`);
		await botaoDoTopo(page).tap();
		await expect
			.poll(() => page.evaluate(() => window.compartilhados))
			.toEqual([{ text: mensagem(`${baseURL ?? ""}/site/imovel/${id}`) }]);
		await expect(page.getByRole("menu")).toHaveCount(0);
	});

	test("desistir de compartilhar não é um erro", async ({ page, api }) => {
		const { id } = await criarImovel(api);
		await folhaDeCompartilhamento(page, "AbortError");
		await entrar(page, "corretor");
		await page.goto(`/imovel/${id}`);
		await botaoDoTopo(page).tap();
		await expect.poll(() => page.evaluate(() => window.compartilhados?.length)).toBe(1);
		await expect(page.getByText(/Não foi possível (compartilhar|copiar)/)).toHaveCount(0);
		await expect(page.getByRole("menu")).toHaveCount(0);
	});

	test("se o aparelho falha ao compartilhar, a ficha avisa", async ({ page, api }) => {
		const { id } = await criarImovel(api);
		await folhaDeCompartilhamento(page, "DataError");
		await entrar(page, "corretor");
		await page.goto(`/imovel/${id}`);
		await botaoDoTopo(page).tap();
		await expect(page.getByText(/Não foi possível compartilhar/)).toBeVisible();
	});

	test("sem o compartilhamento do aparelho, abre o mesmo menu", async ({ page, api }) => {
		const { id } = await criarImovel(api);
		await page.addInitScript(() => {
			Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
		});
		await entrar(page, "corretor");
		await page.goto(`/imovel/${id}`);
		await botaoDoTopo(page).tap();
		await expect(page.getByRole("menuitem", { name: "WhatsApp" })).toBeVisible();
		await expect(page.getByRole("menuitem", { name: "Copiar link" })).toBeVisible();
	});
});
