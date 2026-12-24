import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";
import { mapaLocal } from "../support/mapa-local";

import type { Locator, Page } from "@playwright/test";

import type { Api } from "../fixtures";

const COMPUTADOR = { width: 1280, height: 720 };
const CELULAR = { width: 390, height: 844 };

const botaoFiltros = (page: Page) =>
	page.getByRole("button", { name: "Filtros avançados", exact: true });
const painel = (page: Page) => page.getByRole("dialog", { name: "Filtros avançados" });
const aplicarFiltros = (page: Page) => page.getByRole("button", { name: "Aplicar filtros" });
const parametro = (page: Page, nome: string) => new URL(page.url()).searchParams.get(nome);
const temFoco = (dialogo: Locator) =>
	dialogo.evaluate((elemento) => elemento.contains(document.activeElement));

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

test("Limpar filtros também limpa o que foi preenchido e ainda não foi aplicado", async ({
	page,
}) => {
	await entrar(page, "corretor");
	await botaoFiltros(page).click();
	const bairro = page.getByRole("textbox", { name: "Bairro" });
	const finalidade = page.getByRole("combobox", { name: "Finalidade" });
	await bairro.fill("Manaíra");
	await finalidade.selectOption("aluguel");
	await page.getByRole("button", { name: "Limpar filtros" }).click();
	await expect(bairro).toHaveValue("");
	await expect(finalidade).toHaveValue("");
	await expect(painel(page)).toBeVisible();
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

for (const tela of [COMPUTADOR, CELULAR])
	test(`o × fecha o painel com um clique na posição dele, em ${String(tela.width)} px`, async ({
		page,
	}) => {
		await page.setViewportSize(tela);
		// Com o mapa na tela há o botão de tela cheia, que cobria o ×.
		await mapaLocal(page);
		await entrar(page, "corretor");
		await botaoFiltros(page).click();
		const fechar = page.getByRole("button", { name: "Fechar filtros avançados" });
		await expect(fechar).toBeInViewport();
		const caixa = await fechar.boundingBox();
		if (!caixa) throw new Error("O botão de fechar não tem posição na tela.");
		// O mouse clica no que estiver por cima nessa posição, como o dedo de uma pessoa.
		await page.mouse.click(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
		await expect(aplicarFiltros(page)).toBeHidden();
		expect(await page.evaluate(() => document.fullscreenElement === null)).toBe(true);
		await expect(botaoFiltros(page)).toBeFocused();
	});

test("no celular o painel ocupa a tela, com alvos de toque e rodapé sempre à vista", async ({
	page,
}) => {
	await page.setViewportSize(CELULAR);
	await entrar(page, "corretor");
	await botaoFiltros(page).click();
	const dialogo = painel(page);
	await expect
		.poll(() => dialogo.boundingBox())
		.toEqual({ x: 0, y: 0, width: CELULAR.width, height: CELULAR.height });
	await expect(aplicarFiltros(page)).toBeInViewport({ ratio: 1 });

	const alvos = dialogo.locator(
		"button, select, input:not([type=checkbox]), label:has(input[type=checkbox])",
	);
	const baixos = await alvos.evaluateAll((elementos) =>
		elementos
			.filter((elemento) => elemento.getBoundingClientRect().height < 44)
			.map((elemento) => elemento.outerHTML.slice(0, 120)),
	);
	expect(baixos).toEqual([]);
	const fechar = dialogo.getByRole("button", { name: "Fechar filtros avançados" });
	expect((await fechar.boundingBox())?.width).toBeGreaterThanOrEqual(44);

	// Só os campos rolam: o título, o × e o rodapé continuam na tela no último campo.
	await dialogo.getByRole("group", { name: "Características" }).scrollIntoViewIfNeeded();
	await expect(dialogo.getByRole("heading", { name: "Filtros avançados" })).toBeInViewport();
	await expect(fechar).toBeInViewport({ ratio: 1 });
	await expect(aplicarFiltros(page)).toBeInViewport({ ratio: 1 });
	await expect(dialogo.getByRole("button", { name: "Limpar filtros" })).toBeInViewport({
		ratio: 1,
	});
});

test("o painel abre com o mapa oculto, sem mostrá-lo", async ({ page }) => {
	await entrar(page, "corretor");
	await page.getByRole("button", { name: "Ocultar mapa" }).click();
	await botaoFiltros(page).click();
	await expect(painel(page)).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(painel(page)).toBeHidden();
	await expect(page.getByRole("button", { name: "Mostrar mapa" })).toBeVisible();
});

test("pelo teclado: o foco entra no painel, fica nele e volta ao botão", async ({ page }) => {
	await entrar(page, "corretor");
	const filtros = botaoFiltros(page);
	await filtros.focus();
	await page.keyboard.press("Enter");
	const dialogo = painel(page);
	await expect(dialogo).toBeVisible();
	await expect.poll(() => temFoco(dialogo)).toBe(true);

	// Para trás a partir do primeiro controle e para a frente a partir do último: não sai.
	await page.keyboard.press("Shift+Tab");
	expect(await temFoco(dialogo)).toBe(true);
	await page.keyboard.press("Tab");
	expect(await temFoco(dialogo)).toBe(true);

	await page.keyboard.press("Escape");
	await expect(dialogo).toBeHidden();
	await expect(filtros).toBeFocused();

	await page.keyboard.press("Enter");
	await aplicarFiltros(page).focus();
	await page.keyboard.press("Enter");
	await expect(dialogo).toBeHidden();
	await expect(filtros).toBeFocused();
});

test("as etiquetas dos cartões têm nome, mas não são paradas de Tab", async ({ page }) => {
	await entrar(page, "corretor");
	const cartao = page
		.getByRole("region", { name: "Imóveis encontrados" })
		.getByRole("link")
		.first();
	await expect(cartao.getByRole("img", { name: "Disponível" })).toBeVisible();
	await expect(cartao.locator("[tabindex]")).toHaveCount(0);
});

test("os campos do painel têm a mesma moldura dos campos da página", async ({ page }) => {
	await entrar(page, "corretor");
	const moldura = (campo: Locator) =>
		campo.evaluate((elemento) => {
			const { borderTopWidth, borderTopStyle, borderTopColor, borderTopLeftRadius } =
				getComputedStyle(elemento);
			const { backgroundColor } = getComputedStyle(elemento);
			return [borderTopWidth, borderTopStyle, borderTopColor, borderTopLeftRadius, backgroundColor];
		});
	const daPagina = await moldura(page.getByRole("textbox", { name: "Pesquisar imóveis" }));
	await botaoFiltros(page).click();
	for (const campo of [
		page.getByRole("textbox", { name: "Bairro" }),
		page.getByRole("combobox", { name: "Finalidade" }),
	])
		expect(await moldura(campo)).toEqual(daPagina);
});

for (const tela of [COMPUTADOR, CELULAR])
	test(`no Arquivo, nenhum campo do painel cobre outro em ${String(tela.width)} px`, async ({
		page,
	}) => {
		await page.setViewportSize(tela);
		await entrar(page, "corretor");
		await page.goto("/arquivo");
		await botaoFiltros(page).click();
		const sobrepostos = await painel(page)
			.locator("select, input")
			.evaluateAll((campos) => {
				const caixas = campos.map((campo) => {
					const { left, right, top, bottom } = campo.getBoundingClientRect();
					return { nome: campo.getAttribute("name") ?? "", left, right, top, bottom };
				});
				return caixas.flatMap((caixa, posicao) =>
					caixas
						.slice(posicao + 1)
						.filter(
							(outra) =>
								caixa.left < outra.right &&
								outra.left < caixa.right &&
								caixa.top < outra.bottom &&
								outra.top < caixa.bottom,
						)
						.map((outra) => `${caixa.nome} × ${outra.nome}`),
				);
			});
		expect(sobrepostos).toEqual([]);
	});
