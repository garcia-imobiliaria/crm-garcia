import type { ElementHandle, Page } from "@playwright/test";
import { contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked, faker } from "@crm/testing";
import { entrar, expect, test } from "../fixtures";

/**
 * Elemento do menu lateral montado agora. Se ele continuar conectado depois de uma navegação,
 * o painel trocou só o conteúdo; se sumir, a página inteira foi refeita (e passou pelo carregamento).
 *
 * @param page - Página do teste.
 *
 * @returns O `aside` (complementar) do menu.
 */
async function menuMontado(page: Page): Promise<ElementHandle<HTMLElement | SVGElement>> {
	const menu = page
		.getByRole("complementary")
		.filter({ has: page.getByRole("navigation", { name: "Navegação principal" }) });
	await expect(menu).toBeVisible();
	return menu.elementHandle();
}

/**
 * Confere que o mesmo menu lateral segue na página (não foi desmontado na navegação).
 *
 * @param menu - Menu capturado antes de navegar.
 */
async function esperarMesmoMenu(menu: ElementHandle<HTMLElement | SVGElement>): Promise<void> {
	expect(await menu.evaluate((n) => n.isConnected), "o menu lateral foi recriado").toBe(true);
	// O conteúdo novo fica ao lado do menu, não por baixo dele (tela de computador).
	const sobreposicao = await menu.evaluate((n) => {
		const conteudo = document.querySelector("main");
		if (conteudo === null) return "sem <main>";
		const fimMenu = n.getBoundingClientRect().right;
		return conteudo.getBoundingClientRect().left >= fimMenu ? null : "<main> sob o menu lateral";
	});
	expect(sobreposicao).toBeNull();
}

test("o menu lateral permanece montado ao trocar de seção pelo menu", async ({ page }) => {
	await entrar(page, "gerente");
	const menu = await menuMontado(page);
	const nav = page.getByRole("navigation", { name: "Navegação principal" });
	for (const [rotulo, caminho] of [
		["Contatos", /\/contatos$/],
		["Contratos", /\/contratos$/],
		["Arquivo", /\/arquivo$/],
		["Gerente", /\/administracao$/],
		["Imóveis", /\/(\?.*)?$/],
	] as const) {
		await nav.getByRole("link", { name: rotulo }).click();
		await expect(page).toHaveURL(caminho);
		await expect(nav.getByRole("link", { name: rotulo })).toHaveAttribute("aria-current", "page");
		await esperarMesmoMenu(menu);
	}
});

test("o menu lateral permanece montado ao abrir a edição de um contato e de um imóvel", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const contato = checked(
		await gerente.post("/api/contatos", buildContact({ tipo_pessoa: "fisica" })),
		201,
		contactWriteResponse,
	).dados;
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ tipo_imovel: "casa", finalidade: "venda" })),
		201,
		propertyCreatedResponse,
	).dados;

	await entrar(page, "gerente");
	await page.goto(`/contatos?busca=${encodeURIComponent(contato.nome)}`);
	let menu = await menuMontado(page);
	await page.getByRole("button", { name: contato.nome }).click();
	const ficha = page.getByRole("region", { name: "Detalhes do contato" });
	await ficha.getByRole("link", { name: "Editar contato" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Editar contato" })).toBeVisible();
	await esperarMesmoMenu(menu);

	await page.goto(`/imovel/${imovel.id}`);
	menu = await menuMontado(page);
	await page.getByRole("link", { name: "Editar cadastro" }).click();
	await expect(page).toHaveURL(new RegExp(`/imovel/${imovel.id}/editar$`));
	await esperarMesmoMenu(menu);
});

test("o contador de pedidos no menu acompanha a aprovação sem recarregar a página", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda", visivel_corretores: true }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const novoTitulo = `Contador ${faker.string.alpha({ length: 6 })}`;
	const corretor = await api.como("corretor");
	expect((await corretor.put(`/api/imoveis/${imovel.id}`, { titulo: novoTitulo })).status).toBe(
		202,
	);

	await entrar(page, "gerente");
	await page.goto("/solicitacoes-edicao");
	const menu = await menuMontado(page);
	const gestao = page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: /^Gerente/ });
	const pendentes = Number((await gestao.textContent())?.replace(/\D/g, "") ?? "");
	expect(pendentes).toBeGreaterThan(0);

	const pedido = page.getByRole("article").filter({ hasText: novoTitulo });
	await pedido.getByRole("button", { name: "Aprovar alterações" }).click();
	await expect(page.getByText(novoTitulo)).toBeHidden();
	await expect(gestao).toHaveText(pendentes > 1 ? `Gerente${String(pendentes - 1)}` : "Gerente");
	await esperarMesmoMenu(menu);
});
