import { contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Locator, Page } from "@playwright/test";

/**
 * Luminosidade (0 a 1) do fundo da página, para saber se ela está clara ou escura.
 *
 * @param page - A página aberta.
 *
 * @returns A luminância relativa do fundo do `<body>`.
 */
async function luminosidadeDoFundo(page: Page): Promise<number> {
	const canais = await page.evaluate(() => {
		// O navegador resolve `light-dark()` e devolve a cor final em rgb().
		const cor = getComputedStyle(document.body).backgroundColor;
		return [...cor.matchAll(/[\d.]+/g)].slice(0, 3).map(([valor]) => Number(valor) / 255);
	});
	const [vermelho = 0, verde = 0, azul = 0] = canais.map((canal) =>
		canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4,
	);
	return 0.2126 * vermelho + 0.7152 * verde + 0.0722 * azul;
}

/**
 * Abre o menu Aparência pelo botão do menu lateral.
 *
 * @param page - A página aberta.
 *
 * @returns O menu aberto.
 */
async function abrirAparencia(page: Page): Promise<Locator> {
	await page.getByRole("button", { name: "Aparência" }).click();
	const menu = page.getByRole("menu", { name: "Aparência" });
	await expect(menu).toBeVisible();
	return menu;
}

/**
 * Uma opção de um grupo do menu Aparência aberto.
 *
 * @param page - A página com o menu aberto.
 * @param grupo - "Tema" ou "Densidade".
 * @param opcao - Nome da opção.
 *
 * @returns A opção, um `menuitemradio`.
 */
const opcaoDe = (page: Page, grupo: "Tema" | "Densidade", opcao: string) =>
	page.getByRole("group", { name: grupo }).getByRole("menuitemradio", { name: opcao });

/**
 * Abre o menu Aparência e escolhe uma opção; o menu fecha em seguida.
 *
 * @param page - A página aberta.
 * @param grupo - "Tema" ou "Densidade".
 * @param opcao - Nome da opção.
 */
async function escolher(page: Page, grupo: "Tema" | "Densidade", opcao: string): Promise<void> {
	await abrirAparencia(page);
	await opcaoDe(page, grupo, opcao).click();
	await expect(page.getByRole("menu")).toBeHidden();
}

/**
 * Confere que uma opção aparece marcada, e fecha o menu.
 *
 * @param page - A página aberta.
 * @param grupo - "Tema" ou "Densidade".
 * @param opcao - Nome da opção.
 */
async function esperarMarcada(
	page: Page,
	grupo: "Tema" | "Densidade",
	opcao: string,
): Promise<void> {
	await abrirAparencia(page);
	await expect(opcaoDe(page, grupo, opcao)).toBeChecked();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("menu")).toBeHidden();
}

/**
 * Espaçamentos da lista de contatos, como o navegador os calculou.
 *
 * @param page - A página de Contatos aberta.
 *
 * @returns As margens da página, o recuo de um cartão e o vão entre os cartões.
 */
async function espacamentos(page: Page) {
	const lista = page.locator(".crm-contacts-grid").first();
	const cartao = lista.locator(".crm-contact-card").first();
	await expect(cartao).toBeVisible();
	return {
		pagina: await page.locator("main").evaluate((main) => getComputedStyle(main).padding),
		cartao: await cartao.evaluate((elemento) => getComputedStyle(elemento).padding),
		vao: await lista.evaluate((elemento) => getComputedStyle(elemento).rowGap),
	};
}

const esquemaDaPagina = (page: Page) =>
	page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

test("o tema escolhido no menu vale para o painel e continua depois de recarregar", async ({
	page,
}) => {
	await page.emulateMedia({ colorScheme: "light" });
	await entrar(page, "corretor");
	await esperarMarcada(page, "Tema", "Sistema");
	expect(await luminosidadeDoFundo(page)).toBeGreaterThan(0.8);

	await escolher(page, "Tema", "Escuro");
	await esperarMarcada(page, "Tema", "Escuro");
	await expect.poll(() => esquemaDaPagina(page)).toBe("dark");
	expect(await luminosidadeDoFundo(page)).toBeLessThan(0.1);

	await page.reload();
	await esperarMarcada(page, "Tema", "Escuro");
	expect(await esquemaDaPagina(page)).toBe("dark");

	await escolher(page, "Tema", "Claro");
	await expect.poll(() => luminosidadeDoFundo(page)).toBeGreaterThan(0.8);
});

test("Sistema acompanha o modo do sistema operacional enquanto a página está aberta", async ({
	page,
}) => {
	await page.emulateMedia({ colorScheme: "light" });
	await entrar(page, "corretor");
	expect(await luminosidadeDoFundo(page)).toBeGreaterThan(0.8);
	await page.emulateMedia({ colorScheme: "dark" });
	await expect.poll(() => luminosidadeDoFundo(page)).toBeLessThan(0.1);
});

test("o site público continua claro com o painel no tema escuro", async ({ page }) => {
	await entrar(page, "corretor");
	await escolher(page, "Tema", "Escuro");
	await expect.poll(() => esquemaDaPagina(page)).toBe("dark");
	await page.goto("/site");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	expect(await esquemaDaPagina(page)).toBe("light");
});

test("a densidade Compacta aperta a lista, continua depois de recarregar e a Confortável volta ao que era", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	checked(await gerente.post("/api/contatos", buildContact()), 201, contactWriteResponse);
	await entrar(page, "gerente");
	await page.goto("/contatos");
	const original = { pagina: "34px 36px 48px", cartao: "7px", vao: "5px" };
	const compacta = { pagina: "16px", cartao: "5px", vao: "3px" };
	expect(await espacamentos(page)).toEqual(original);
	await esperarMarcada(page, "Densidade", "Confortável");

	await escolher(page, "Densidade", "Compacta");
	await expect.poll(() => espacamentos(page)).toEqual(compacta);

	await page.reload();
	await expect.poll(() => espacamentos(page)).toEqual(compacta);
	await esperarMarcada(page, "Densidade", "Compacta");

	await escolher(page, "Densidade", "Confortável");
	await expect.poll(() => espacamentos(page)).toEqual(original);
});

test("a densidade Compacta aperta os cartões da ficha do imóvel, mas não os formulários", async ({
	page,
	api,
}) => {
	const { dados } = checked(
		await (await api.como("gerente")).post("/api/imoveis", buildProperty()),
		201,
		propertyCreatedResponse,
	);
	const recuo = (elemento: Locator) =>
		elemento.first().evaluate((alvo) => getComputedStyle(alvo).padding);
	const cartao = page.locator(".crm-detail .crm-sheet");
	const formulario = page.locator("form.crm-sheet");

	await entrar(page, "administrador");
	await page.goto("/usuarios/novo");
	const formularioOriginal = await recuo(formulario);
	await page.goto(`/imovel/${dados.id}`);
	expect(await recuo(cartao)).toBe("24px");

	await escolher(page, "Densidade", "Compacta");
	await expect.poll(() => recuo(cartao)).toBe("10px");
	await page.goto("/usuarios/novo");
	expect(await recuo(formulario)).toBe(formularioOriginal);
});

test("o menu Aparência funciona com o menu lateral recolhido", async ({ page }) => {
	await entrar(page, "corretor");
	await page.getByRole("button", { name: "Recolher menu lateral" }).click();
	await expect(page.getByRole("button", { name: "Expandir menu lateral" })).toBeVisible();

	await escolher(page, "Tema", "Escuro");
	await expect.poll(() => esquemaDaPagina(page)).toBe("dark");
	await esperarMarcada(page, "Tema", "Escuro");
	await expect(page.getByRole("button", { name: "Aparência" })).toBeFocused();
});

test.describe("celular", () => {
	test.use({ viewport: { width: 390, height: 844 } });

	test("o menu Aparência abre sobre a gaveta, e as escolhas continuam ao reabri-la", async ({
		page,
	}) => {
		await entrar(page, "corretor");
		await page.getByRole("button", { name: "Abrir menu" }).click();
		const gaveta = page.getByRole("dialog", { name: "Menu" });
		// Com o menu Aparência aberto, a gaveta sai da árvore de acessibilidade.
		const botao = gaveta.getByRole("button", { name: "Aparência" });
		await expect(botao).toBeVisible();
		expect((await botao.boundingBox())?.height).toBeGreaterThanOrEqual(44);

		// Esc fecha só o menu; o foco volta ao botão e a gaveta continua aberta.
		await abrirAparencia(page);
		await page.keyboard.press("Escape");
		await expect(page.getByRole("menu")).toBeHidden();
		await expect(gaveta).toBeVisible();
		await expect(botao).toBeFocused();

		await abrirAparencia(page);
		const compacta = opcaoDe(page, "Densidade", "Compacta");
		await expect
			.poll(async () => (await compacta.boundingBox())?.height)
			.toBeGreaterThanOrEqual(44);
		await compacta.click();
		await expect(page.getByRole("menu")).toBeHidden();
		await expect(gaveta).toBeVisible();
		await escolher(page, "Tema", "Escuro");
		await expect.poll(() => esquemaDaPagina(page)).toBe("dark");

		await gaveta.getByRole("button", { name: "Fechar menu" }).click();
		await expect(gaveta).toBeHidden();
		await page.getByRole("button", { name: "Abrir menu" }).click();
		await esperarMarcada(page, "Densidade", "Compacta");
		await esperarMarcada(page, "Tema", "Escuro");
	});
});
