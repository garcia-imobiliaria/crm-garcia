import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { abrirMenuNoCelular, sair } from "../fixtures";

import { capturar, entrar, expect, test } from "./apoio";

import type { Locator, Page } from "@playwright/test";

import type { Session } from "@crm/testing";

/** Tempo com uma página parada na API, para o que a pessoa vê enquanto espera. */
const ESPERA_MS = 500;

/**
 * Imóvel de venda que os outros corretores veem.
 *
 * @param dono - Sessão de quem cadastra.
 * @param titulo - Título do anúncio.
 *
 * @returns O id do imóvel.
 */
async function criarImovel(dono: Session, titulo: string): Promise<string> {
	return checked(
		await dono.post("/api/imoveis", {
			...buildProperty({
				tipo_imovel: "casa",
				finalidade: "venda",
				valor_venda: 580_000,
				titulo,
			}),
			visivel_corretores: true,
		}),
		201,
		propertyCreatedResponse,
	).dados.id;
}

/**
 * Cartão do pedido de um imóvel nas listas.
 *
 * @param page - Página do roteiro.
 * @param titulo - Título do imóvel.
 *
 * @returns O cartão.
 */
function pedido(page: Page, titulo: string): Locator {
	return page.getByRole("article").filter({ hasText: titulo });
}

/**
 * Põe um elemento no meio da tela antes da captura.
 *
 * @param alvo - Elemento.
 */
async function centralizar(alvo: Locator): Promise<void> {
	await alvo.evaluate((elemento) => {
		elemento.scrollIntoView({ block: "center" });
	});
}

/**
 * Abre a recusa de um pedido e escreve o motivo, sem enviar.
 *
 * @param page - Página do roteiro.
 * @param titulo - Título do imóvel.
 * @param motivo - Motivo da recusa.
 */
async function recusarCom(page: Page, titulo: string, motivo: string): Promise<void> {
	await pedido(page, titulo).getByRole("button", { name: "Recusar" }).click();
	await page.getByRole("textbox", { name: "Motivo da recusa" }).fill(motivo);
}

test("pedir a alteração e a exclusão de um imóvel, e a gestão decidir", async ({
	page,
	api,
	segurarNaApi,
}) => {
	const gerente = await api.como("gerente");
	const corretor = await api.como("corretor");
	const aprovar = "Casa com quintal no Bessa";
	const recusar = "Casa de esquina em Tambaú";
	const excluir = "Casa em Manaíra cadastrada em dobro";
	const manter = "Casa no Cabo Branco";
	const idAprovar = await criarImovel(gerente, aprovar);
	const idRecusar = await criarImovel(gerente, recusar);
	const idExcluir = await criarImovel(corretor, excluir);
	const idManter = await criarImovel(corretor, manter);

	/**
	 * Segura o pedido à API, faz a ação e captura o que a pessoa vê enquanto espera.
	 *
	 * @param caminho - Caminho da API.
	 * @param agir - Ação que faz a página pedir os dados.
	 * @param passo - Nome da captura.
	 */
	async function esperando(caminho: string, agir: () => Promise<unknown>, passo: string) {
		const parado = await segurarNaApi(caminho);
		await agir();
		await parado.chegou();
		await page.waitForTimeout(ESPERA_MS);
		await capturar(page, passo);
		await parado.liberar();
	}

	// O corretor propõe uma mudança num imóvel que outra pessoa cadastrou.
	await entrar(page, "corretor");
	await page.goto(`/imovel/${idAprovar}`);
	await esperando(
		`/api/imoveis/${idAprovar}`,
		() => page.getByRole("link", { name: "Editar cadastro" }).click(),
		"1 abrindo a edicao",
	);
	await expect(
		page.getByText("As alterações serão enviadas para aprovação da gestão."),
	).toBeVisible();
	await capturar(page, "2 aviso de aprovacao");
	await page.getByRole("textbox", { name: "Valor de venda" }).fill("61000000");
	await page.getByRole("spinbutton", { name: "Quartos" }).fill("4");
	await page.getByRole("switch", { name: "Aceita permuta" }).check();
	await centralizar(page.getByRole("textbox", { name: "Valor de venda" }));
	await capturar(page, "3 valor alterado");
	await esperando(
		"/api/solicitacoes-edicao",
		() => page.getByRole("button", { name: "Enviar para aprovação" }).click(),
		"4 enviando o pedido",
	);
	await expect(page.getByText(/Solicitação enviada/)).toBeVisible();
	await capturar(page, "5 pedido enviado");
	expect((await corretor.put(`/api/imoveis/${idRecusar}`, { valor_venda: 450_000 })).status).toBe(
		202,
	);

	// Pede a exclusão de um imóvel.
	await page.goto(`/imovel/${idExcluir}`);
	const motivo = page.getByLabel("Motivo da solicitação (opcional)");
	await motivo.fill("Cadastrei este imóvel duas vezes.");
	await centralizar(motivo);
	await capturar(page, "6 pedir exclusao");
	await page.getByRole("button", { name: "Solicitar exclusão" }).click();
	const espera = page.getByText(/solicitação de exclusão aguardando a gestão/);
	await expect(espera).toBeVisible();
	await centralizar(espera);
	await capturar(page, "7 exclusao pedida");
	await corretor.post(`/api/imoveis/${idManter}/solicitacoes-exclusao`, {
		motivo: "O proprietário desistiu de vender.",
	});

	// Acompanha enquanto espera.
	await abrirMenuNoCelular(page);
	await esperando(
		"/api/solicitacoes/contagens",
		() => page.getByRole("link", { name: /Minhas solicitações/ }).click(),
		"8 abrindo minhas solicitacoes",
	);
	await expect(page.getByRole("heading", { level: 1, name: "Minhas solicitações" })).toBeVisible();
	await capturar(page, "9 minhas solicitacoes");
	await esperando(
		"/api/solicitacoes-exclusao",
		() => page.getByRole("link", { name: /Acompanhar solicitações de exclusão/ }).click(),
		"10 abrindo exclusoes",
	);
	await expect(pedido(page, excluir)).toBeVisible();
	await capturar(page, "11 exclusoes pendentes");

	// A gestão decide.
	await sair(page);
	await entrar(page, "gerente");
	await page.goto("/administracao");
	await capturar(page, "12 gestao");
	await esperando(
		"/api/solicitacoes-edicao",
		() => page.getByRole("link", { name: /Revisar solicitações de alteração/ }).click(),
		"13 abrindo alteracoes",
	);
	await centralizar(pedido(page, aprovar).getByRole("button", { name: "Aprovar alterações" }));
	await capturar(page, "14 revisar alteracao");
	await pedido(page, aprovar).getByRole("button", { name: "Aprovar alterações" }).click();
	await expect(pedido(page, aprovar)).toHaveCount(0);
	await recusarCom(page, recusar, "O proprietário ainda não autorizou o novo valor.");
	await capturar(page, "15 motivo da recusa");
	await page.getByRole("button", { name: "Recusar solicitação" }).click();
	await expect(pedido(page, recusar)).toHaveCount(0);
	await page.evaluate(() => {
		window.scrollTo(0, 0);
	});
	await esperando(
		"/api/solicitacoes-edicao",
		() => page.getByRole("link", { name: "Aprovadas" }).click(),
		"16 trocando de aba",
	);
	await expect(pedido(page, aprovar)).toBeVisible();

	await page.goto("/solicitacoes-exclusao");
	await expect(pedido(page, excluir)).toBeVisible();
	await capturar(page, "17 revisar exclusao");
	page.once("dialog", (dialogo) => void dialogo.accept());
	await esperando(
		"/api/solicitacoes-exclusao",
		() => pedido(page, excluir).getByRole("button", { name: "Aprovar e excluir" }).click(),
		"18 aprovando a exclusao",
	);
	await expect(pedido(page, excluir)).toHaveCount(0);
	await recusarCom(page, manter, "O proprietário confirmou que quer vender.");
	await page.getByRole("button", { name: "Recusar solicitação" }).click();
	await expect(pedido(page, manter)).toHaveCount(0);

	// O corretor vê o resultado: o número no menu, os cartões e o motivo de cada recusa.
	await sair(page);
	await entrar(page, "corretor");
	await page.goto("/solicitacoes");
	await capturar(page, "19 decisoes novas");
	await page.getByRole("link", { name: /Acompanhar solicitações de alteração/ }).click();
	await expect(pedido(page, recusar).getByText("Nova", { exact: true })).toBeVisible();
	await centralizar(pedido(page, recusar).getByText("Motivo da recusa"));
	await capturar(page, "20 alteracao recusada com motivo");
	await centralizar(pedido(page, aprovar).getByText(/Decisão de/));
	await capturar(page, "21 alteracao aprovada");
	await page.goto("/solicitacoes-exclusao");
	await expect(pedido(page, manter).getByText("Recusada", { exact: true })).toBeVisible();
	await capturar(page, "22 exclusoes decididas");
});
