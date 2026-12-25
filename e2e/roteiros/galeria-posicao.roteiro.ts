import { galleryResponse, propertyCreatedResponse, propertyDetailResponse } from "@crm/shared";
import { buildProperty, checked, png, presente } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

import type { Locator, Page } from "@playwright/test";

/** Tempo com o pedido parado na API, para o que a pessoa vê enquanto espera. */
const ESPERA_MS = 600;

/** Tempo para a galeria terminar de se atualizar, mesmo quando um toque não faz nada. */
const ASSENTAR_MS = 1500;

/** Distância do topo da tela em que fica o botão a tocar, com o campo de posição à vista. */
const ALTURA_DO_BOTAO = 130;

/** Fotos do exemplo, cada uma de uma cor e com um título, para a ordem ficar visível. */
const FOTOS = [
	{ titulo: "Fachada", rgb: [120, 150, 175] },
	{ titulo: "Sala", rgb: [180, 150, 120] },
	{ titulo: "Cozinha", rgb: [110, 160, 120] },
	{ titulo: "Quarto", rgb: [165, 125, 170] },
] satisfies { titulo: string; rgb: [number, number, number] }[];

/**
 * Um toque de verdade no meio do elemento: `locator.click` esperaria um botão desativado voltar,
 * a pessoa não.
 *
 * @param page - Página do roteiro.
 * @param alvo - Elemento tocado.
 */
async function tocar(page: Page, alvo: Locator): Promise<void> {
	const caixa = presente((await alvo.boundingBox()) ?? undefined);
	await page.mouse.click(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
}

test("galeria: a espera das fotos e um toque logo depois de digitar a posição", async ({
	page,
	api,
	segurarNaApi,
}) => {
	const corretor = await api.como("corretor");
	const { id } = checked(
		await corretor.post("/api/imoveis", buildProperty({ tipo_imovel: "casa" })),
		201,
		propertyCreatedResponse,
	).dados;
	for (const { rgb } of FOTOS)
		checked(
			await corretor.upload(`/api/imoveis/${id}/fotos`, png({ rgb }), "image/png"),
			201,
			galleryResponse,
		);
	const { fotos } = checked(
		await corretor.get(`/api/imoveis/${id}`),
		200,
		propertyDetailResponse,
	).dados;
	for (const [indice, { titulo }] of FOTOS.entries())
		await corretor.put(`/api/imoveis/${id}/fotos/${presente(fotos[indice]).id}`, { titulo });

	await entrar(page, "corretor");
	const pedido = await segurarNaApi(`/api/imoveis/${id}`);
	const abertura = page.goto(`/imovel/${id}/midia`);
	await pedido.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "1 carregando");
	await pedido.liberar();
	await abertura;
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (4)" })).toBeVisible();

	const botao = page.getByRole("article").nth(1).getByRole("button", { name: "Definir capa" });
	await botao.evaluate((elemento, topo) => {
		window.scrollBy(0, elemento.getBoundingClientRect().top - topo);
	}, ALTURA_DO_BOTAO);
	await tocar(page, page.getByRole("spinbutton", { name: "Posição da foto 3" }));
	await page.keyboard.press("Control+A");
	await page.keyboard.type("1");
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "2 posicao digitada");
	await tocar(page, botao);
	await expect(page.getByText("Ordem e capa atualizadas.")).toBeVisible();
	await page.waitForTimeout(ASSENTAR_MS);
	// A capa que ficou, à vista.
	await page
		.getByRole("article")
		.first()
		.evaluate((elemento) => {
			elemento.scrollIntoView({ block: "center" });
		});
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "3 depois do toque");
});
