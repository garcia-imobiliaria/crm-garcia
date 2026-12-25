import { contactListResponse, contactWriteResponse } from "@crm/shared";
import { buildContact, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

import type { Api } from "../fixtures";

/** Aviso de quem sai com o formulário alterado. */
const AVISO = /Sair sem salvar\?/;

/** Página de um contato, fora a de cadastro. */
const PAGINA_DO_CONTATO = /\/contatos\/[0-9a-f-]{36}(\?|$)/;

/**
 * Abre o cadastro e digita o nome.
 *
 * @param page - Página do corretor.
 *
 * @returns O nome, que nenhum outro contato tem.
 */
async function novoContato(page: Page): Promise<string> {
	const nome = `Contato ${faker.string.alpha(12)}`;
	await page.goto("/contatos/novo");
	await page.getByRole("textbox", { name: /^Nome completo/ }).fill(nome);
	return nome;
}

/**
 * Quantos contatos o corretor encontra pelo nome.
 *
 * @param api - API semeada do teste.
 * @param nome - Nome procurado.
 *
 * @returns O total.
 */
async function quantos(api: Api, nome: string): Promise<number> {
	const corretor = await api.como("corretor");
	const busca = new URLSearchParams({ busca: nome }).toString();
	return checked(await corretor.get(`/api/contatos?${busca}`), 200, contactListResponse).total;
}

/**
 * Responde aos avisos da página e os guarda.
 *
 * @param page - Página do corretor.
 *
 * @returns Os avisos vistos e se a pessoa aceita sair.
 */
function avisosDe(page: Page) {
	const estado = { vistos: new Array<string>(), sair: false };
	page.on("dialog", async (dialogo) => {
		estado.vistos.push(dialogo.message());
		await (estado.sair ? dialogo.accept() : dialogo.dismiss());
	});
	return estado;
}

test.beforeEach(async ({ page }) => {
	await entrar(page, "corretor");
});

test("um segundo toque em salvar não cadastra o contato em dobro", async ({ page, api }) => {
	const nome = await novoContato(page);
	const pagina = Promise.withResolvers<undefined>();
	const pedida = page.waitForRequest(
		(pedido) => PAGINA_DO_CONTATO.test(pedido.url()) && !pedido.url().includes("/api/"),
	);
	await page.route(PAGINA_DO_CONTATO, async (rota) => {
		if (!rota.request().url().includes("/api/")) await pagina.promise;
		await rota.continue();
	});
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await pedida;
	// O contato já foi gravado e a página dele ainda carrega.
	await expect(page.getByRole("button", { name: "Salvando…" })).toBeDisabled();
	pagina.resolve(undefined);
	await expect(page).toHaveURL(PAGINA_DO_CONTATO);
	expect(await quantos(api, nome)).toBe(1);
});

test("a conexão cai depois de gravar: tentar de novo guarda a última versão, uma vez só", async ({
	page,
	api,
}) => {
	const nome = await novoContato(page);
	let caiu = false;
	await page.route("**/api/contatos", async (rota) => {
		if (caiu || rota.request().method() !== "POST") return rota.continue();
		caiu = true;
		await rota.fetch();
		return rota.abort("connectionreset");
	});
	const salvar = page.getByRole("button", { name: "Salvar contato" });
	await salvar.click();
	await expect(page.getByRole("alert").filter({ hasText: "Não foi possível" })).toBeVisible();
	await page.getByRole("textbox", { name: /^Nome completo/ }).fill(`${nome} Final`);
	await salvar.click();
	await expect(page).toHaveURL(PAGINA_DO_CONTATO);
	await expect(page.getByRole("heading", { level: 1, name: `${nome} Final` })).toBeVisible();
	expect(await quantos(api, nome)).toBe(1);
});

test("sair do cadastro alterado pergunta antes: link, voltar do navegador e Cancelar", async ({
	page,
}) => {
	await page.goto("/contatos");
	await page.getByRole("link", { name: "Novo contato" }).click();
	const campo = page.getByRole("textbox", { name: /^Nome completo/ });
	await campo.fill("Marina");
	const avisos = avisosDe(page);
	const cancelar = page.getByRole("button", { name: "Cancelar" });

	await page.getByRole("link", { name: "Voltar aos contatos" }).click();
	await expect.poll(() => avisos.vistos.length).toBe(1);
	await page.evaluate(() => {
		history.back();
	});
	await expect.poll(() => avisos.vistos.length).toBe(2);
	await cancelar.click();
	await expect.poll(() => avisos.vistos.length).toBe(3);
	for (const aviso of avisos.vistos) expect(aviso).toMatch(AVISO);
	await expect(page).toHaveURL(/\/contatos\/novo$/);
	await expect(campo).toHaveValue("Marina");

	avisos.sair = true;
	await cancelar.click();
	await expect(page).toHaveURL(/\/contatos(\?|$)/);
	expect(avisos.vistos).toHaveLength(4);
});

test("editar um contato: Cancelar só pergunta com alterações, e salvar não pergunta", async ({
	page,
	api,
}) => {
	const corretor = await api.como("corretor");
	const { id } = checked(
		await corretor.post("/api/contatos", buildContact({ tipo_pessoa: "fisica" })),
		201,
		contactWriteResponse,
	).dados;
	const avisos = avisosDe(page);
	const editar = page.getByRole("button", { name: "Editar contato" });
	const campo = page.getByRole("textbox", { name: /^Nome completo/ });
	const cancelar = page.getByRole("button", { name: "Cancelar" });
	await page.goto(`/contatos/${id}`);
	await editar.click();
	await cancelar.click();
	await expect(campo).toHaveCount(0);
	expect(avisos.vistos).toEqual([]);

	await editar.click();
	await campo.fill("Nome Alterado");
	await cancelar.click();
	await expect.poll(() => avisos.vistos.length).toBe(1);
	await expect(campo).toHaveValue("Nome Alterado");
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Nome Alterado" })).toBeVisible();
	await page.getByRole("link", { name: "Voltar aos contatos" }).click();
	await expect(page).toHaveURL(/\/contatos(\?|$)/);
	expect(avisos.vistos).toHaveLength(1);
});
