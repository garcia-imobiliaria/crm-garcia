import { propertyCreatedResponse, propertyDetailResponse } from "@crm/shared";
import { buildProperty, checked, png, presente } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Locator, Page } from "@playwright/test";

import type { Api } from "../fixtures";

/** Imóvel do corretor com a quantidade pedida de fotos, enviadas pela API. */
async function imovelComFotos(api: Api, quantidade: number) {
	const corretor = await api.como("corretor");
	const { id } = checked(
		await corretor.post("/api/imoveis", buildProperty({ tipo_imovel: "casa" })),
		201,
		propertyCreatedResponse,
	).dados;
	for (let numero = 1; numero <= quantidade; numero++)
		expect(
			(
				await corretor.upload(
					`/api/imoveis/${id}/fotos`,
					png({ rgb: [numero * 40, 90, 90] }),
					"image/png",
				)
			).status,
		).toBe(201);
	const fotos = async () =>
		checked(await corretor.get(`/api/imoveis/${id}`), 200, propertyDetailResponse).dados.fotos;
	return { id, fotos };
}

/** Abre a mídia do imóvel no celular, onde a galeria fica mais longa. */
async function abrirGaleria(page: Page, id: string, quantidade: number) {
	await page.setViewportSize({ width: 390, height: 844 });
	await entrar(page, "corretor");
	await page.goto(`/imovel/${id}/midia`);
	await expect(
		page.getByRole("heading", { name: `Fotos do imóvel (${String(quantidade)})` }),
	).toBeVisible();
}

/** A foto na posição pedida, a partir de 1. */
const cartao = (page: Page, posicao: number): Locator => page.getByRole("article").nth(posicao - 1);

test("corretor envia, titula, reordena, define a capa e exclui fotos", async ({ page, api }) => {
	const corretor = await api.como("corretor");
	const imovel = checked(
		await corretor.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const fotos = async () =>
		checked(await corretor.get(`/api/imoveis/${imovel.id}`), 200, propertyDetailResponse).dados
			.fotos;

	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}/midia`);
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (0)" })).toBeVisible();

	// Envio de duas imagens geradas, de cores diferentes.
	await page.getByLabel("Selecionar fotos").setInputFiles([
		{
			name: "vermelha.png",
			mimeType: "image/png",
			buffer: Buffer.from(png({ rgb: [200, 40, 40] })),
		},
		{ name: "azul.png", mimeType: "image/png", buffer: Buffer.from(png({ rgb: [40, 40, 200] })) },
	]);
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (2)" })).toBeVisible();
	await expect(page.getByRole("img", { name: /foto 2$/ })).toBeVisible();
	const [primeira, segunda] = await fotos();
	expect(presente(primeira).is_capa).toBe(true);

	// Título da primeira foto.
	const titulo = page.getByRole("textbox", { name: "Título da foto" }).first();
	await titulo.fill("Sala de estar");
	await titulo.blur();
	await expect.poll(async () => (await fotos())[0]?.titulo).toBe("Sala de estar");

	// Reordenação pela posição: a segunda foto passa a primeira.
	await page.getByRole("spinbutton", { name: "Posição da foto 2" }).fill("1");
	await page.getByRole("spinbutton", { name: "Posição da foto 2" }).blur();
	await expect.poll(async () => (await fotos())[0]?.id).toBe(presente(segunda).id);
	// A API muda antes de o painel atualizar; espera a nova ordem aparecer na tela.
	await expect(
		page.getByRole("article").nth(1).getByRole("img", { name: "Sala de estar" }),
	).toBeVisible();

	// A segunda da lista (a primeira enviada) vira a capa por escolha do usuário.
	await page.getByRole("article").nth(1).getByRole("button", { name: "Definir capa" }).click();
	await expect
		.poll(async () => (await fotos()).find((foto) => foto.is_capa)?.id)
		.toBe(presente(primeira).id);

	// Exclusão de uma foto.
	await page.getByRole("article").first().getByRole("button", { name: "Excluir" }).click();
	await page
		.getByRole("dialog", { name: "Excluir 1 foto(s)?" })
		.getByRole("button", { name: "Confirmar exclusão" })
		.click();
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (1)" })).toBeVisible();
	expect(await fotos()).toHaveLength(1);
});

for (const [caso, resposta, motivo] of [
	[
		"a mensagem do servidor",
		{
			status: 507,
			contentType: "application/json",
			body: JSON.stringify({ sucesso: false, mensagem: "O armazenamento de arquivos está cheio." }),
		},
		"O armazenamento de arquivos está cheio.",
	],
	[
		"o código, quando a resposta não é do CRM",
		{ status: 413, contentType: "text/html", body: "<html>Request Entity Too Large</html>" },
		"o servidor respondeu 413",
	],
] as const) {
	test(`um envio recusado mostra ${caso}`, async ({ page, api }) => {
		const corretor = await api.como("corretor");
		const imovel = checked(
			await corretor.post("/api/imoveis", buildProperty({ tipo_imovel: "casa" })),
			201,
			propertyCreatedResponse,
		).dados;
		// O servidor de produção recusa o envio (disco cheio, proxy na frente).
		await page.route(`**/api/imoveis/${imovel.id}/fotos`, (rota) =>
			rota.request().method() === "POST" ? rota.fulfill(resposta) : rota.continue(),
		);
		await entrar(page, "corretor");
		await page.goto(`/imovel/${imovel.id}/midia`);
		await page
			.getByLabel("Selecionar fotos")
			.setInputFiles([{ name: "foto.png", mimeType: "image/png", buffer: Buffer.from(png()) }]);
		const alerta = page.getByRole("alert").filter({ hasText: "fotos confirmadas" });
		await expect(alerta).toContainText("0 de 1 fotos confirmadas");
		await expect(alerta).toContainText(motivo);
	});
}

test("a exclusão é confirmada num diálogo à vista, que devolve o foco", async ({ page, api }) => {
	const { id, fotos } = await imovelComFotos(api, 4);
	await abrirGaleria(page, id, 4);
	const excluir = cartao(page, 4).getByRole("button", { name: "Excluir" });
	const dialogo = page.getByRole("dialog", { name: "Excluir 1 foto(s)?" });
	const cancelar = dialogo.getByRole("button", { name: "Cancelar" });

	await excluir.click();
	await expect(dialogo).toBeInViewport();
	await expect(cancelar).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(dialogo).toBeHidden();
	await expect(excluir).toBeFocused();

	await excluir.click();
	await cancelar.click();
	await expect(dialogo).toBeHidden();
	await expect(excluir).toBeFocused();
	expect(await fotos()).toHaveLength(4);

	// A última foto some: o foco vai para a que ficou no fim, sem rolar até o topo.
	await excluir.click();
	await dialogo.getByRole("button", { name: "Confirmar exclusão" }).click();
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (3)" })).toBeVisible();
	await expect(page.getByRole("article", { name: "Foto 3" })).toBeFocused();
	await expect(page.getByRole("article", { name: "Foto 3" })).toBeInViewport();
});

test("excluir selecionadas também pede confirmação no diálogo", async ({ page, api }) => {
	const { id, fotos } = await imovelComFotos(api, 3);
	await abrirGaleria(page, id, 3);
	await page.getByRole("checkbox", { name: "Selecionar foto 1" }).check();
	await page.getByRole("checkbox", { name: "Selecionar foto 2" }).check();
	const excluir = page.getByRole("button", { name: "Excluir selecionadas" });
	const dialogo = page.getByRole("dialog", { name: "Excluir 2 foto(s)?" });

	await excluir.click();
	await page.keyboard.press("Escape");
	await expect(excluir).toBeFocused();

	await excluir.click();
	await dialogo.getByRole("button", { name: "Confirmar exclusão" }).click();
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (1)" })).toBeVisible();
	await expect(page.getByRole("article", { name: "Foto 1" })).toBeFocused();

	// Sem nenhuma foto, o foco vai para o botão de adicionar.
	await cartao(page, 1).getByRole("button", { name: "Excluir" }).click();
	await page.getByRole("button", { name: "Confirmar exclusão" }).click();
	await expect(page.getByRole("button", { name: "Adicionar fotos" })).toBeFocused();
	expect(await fotos()).toHaveLength(0);
});
