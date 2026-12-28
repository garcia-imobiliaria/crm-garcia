import {
	contactWriteResponse,
	deletionRequestListResponse,
	editRequestListResponse,
	propertyCreatedResponse,
} from "@crm/shared";
import { buildContact, buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { ElementHandle, Locator, Page } from "@playwright/test";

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
	expect(
		await menu.evaluate((elemento) => elemento.isConnected),
		"o menu lateral foi recriado",
	).toBe(true);
	// O conteúdo novo fica ao lado do menu, não por baixo dele (tela de computador).
	const sobreposicao = await menu.evaluate((elemento) => {
		const conteudo = document.querySelector("main");
		if (conteudo === null) return "sem <main>";
		const fimMenu = elemento.getBoundingClientRect().right;
		return conteudo.getBoundingClientRect().left >= fimMenu ? null : "<main> sob o menu lateral";
	});
	expect(sobreposicao).toBeNull();
}

/**
 * Contraste entre a cor do texto e a do fundo de um elemento (fórmula da WCAG).
 *
 * @param alvo - Elemento com texto e fundo próprio.
 *
 * @returns A razão de contraste, de 1 a 21.
 */
async function contrasteDoTexto(alvo: Locator): Promise<number> {
	return alvo.evaluate((elemento) => {
		const luminancia = (cor: string) => {
			const [vermelho = 0, verde = 0, azul = 0] = (cor.match(/\d+(\.\d+)?/g) ?? []).map(Number);
			const canal = (valor: number) => {
				const proporcao = valor / 255;
				return proporcao <= 0.03928 ? proporcao / 12.92 : ((proporcao + 0.055) / 1.055) ** 2.4;
			};
			return 0.2126 * canal(vermelho) + 0.7152 * canal(verde) + 0.0722 * canal(azul);
		};
		const estilo = getComputedStyle(elemento);
		const [claro, escuro] = [luminancia(estilo.color), luminancia(estilo.backgroundColor)].sort(
			(primeira, segunda) => segunda - primeira,
		);
		return ((claro ?? 0) + 0.05) / ((escuro ?? 0) + 0.05);
	});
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
		await gerente.post(
			"/api/contatos",
			// Nome único: um nome sorteado pode coincidir com um contato da semente.
			buildContact({ tipo_pessoa: "fisica", nome: `Menu lateral ${faker.string.alphanumeric(6)}` }),
		),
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
	await page.getByRole("button", { name: contato.nome, exact: true }).click();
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
	const gestao = page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: /^Gerente/ });
	const pendentes =
		checked(await gerente.get("/api/solicitacoes-edicao"), 200, editRequestListResponse).total +
		checked(await gerente.get("/api/solicitacoes-exclusao"), 200, deletionRequestListResponse)
			.total;
	await expect(gestao).toHaveText(`Gerente${String(pendentes)}`);
	// O número precisa ser legível (WCAG AA, 4,5:1) com o item inativo e ativo; o axe não
	// avalia o menu fixo.
	const contador = gestao.getByText(String(pendentes), { exact: true });
	expect(await contrasteDoTexto(contador)).toBeGreaterThanOrEqual(4.5);
	await page.goto("/solicitacoes-edicao");
	expect(await contrasteDoTexto(contador)).toBeGreaterThanOrEqual(4.5);
	const menu = await menuMontado(page);

	const pedido = page.getByRole("article").filter({ hasText: novoTitulo });
	await pedido.getByRole("button", { name: "Aprovar alterações" }).click();
	await expect(page.getByText(novoTitulo)).toBeHidden();
	await expect(gestao).toHaveText(pendentes > 1 ? `Gerente${String(pendentes - 1)}` : "Gerente");
	await esperarMesmoMenu(menu);
});

test("se o painel inteiro falha, tentar de novo o carrega", async ({ page, segurarNaApi }) => {
	await entrar(page, "gerente");
	// O menu espera esta contagem: a falha dela derruba a moldura do painel, não só a página.
	const pedidos = await segurarNaApi("/api/solicitacoes/contagens");
	const abertura = page.goto("/novidades");
	await pedidos.chegou();
	await pedidos.liberar(500);
	await abertura;
	const erro = page.getByRole("heading", {
		level: 1,
		name: "Não foi possível carregar esta página",
	});
	await expect(erro).toBeVisible();
	await expect(page.getByRole("link", { name: "Ir para o login" })).toBeVisible();
	await page.getByRole("button", { name: "Tentar novamente" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Novidades" })).toBeVisible();
	await expect(erro).toBeHidden();
});
