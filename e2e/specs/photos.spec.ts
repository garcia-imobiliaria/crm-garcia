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

/**
 * Um toque de verdade no meio do elemento: `locator.click` esperaria um botão desativado voltar,
 * a pessoa não.
 */
async function tocar(page: Page, alvo: Locator) {
	await alvo.scrollIntoViewIfNeeded();
	const caixa = presente((await alvo.boundingBox()) ?? undefined);
	await page.mouse.click(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
}

/** Digita a nova posição e deixa o cursor no campo, como quem vai tocar em outra coisa. */
async function digitarPosicao(page: Page, foto: number, posicao: number) {
	await tocar(page, page.getByRole("spinbutton", { name: `Posição da foto ${String(foto)}` }));
	await page.keyboard.press("Control+A");
	await page.keyboard.type(String(posicao));
}

/** Segura o primeiro pedido de nova ordem, como numa rede lenta, até `liberar`. */
async function segurarOrdem(page: Page) {
	const portao = Promise.withResolvers<undefined>();
	let pedidos = 0;
	await page.route("**/fotos/ordem", async (rota) => {
		if (++pedidos === 1) await portao.promise;
		await rota.continue();
	});
	return () => {
		portao.resolve(undefined);
	};
}

/** Galeria de três fotos no computador, onde as três aparecem lado a lado. */
async function tresFotosLadoALado(page: Page, api: Api) {
	const { id, fotos } = await imovelComFotos(api, 3);
	const originais = (await fotos()).map((foto) => foto.id);
	await abrirGaleria(page, id, 3);
	await page.setViewportSize({ width: 1280, height: 900 });
	const ordem = async () => (await fotos()).map((foto) => foto.id);
	return { originais, ordem };
}

/** Arquivo como o seletor de arquivos o recebe. */
const arquivo = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer });
const fotoValida = (name: string) => arquivo(name, "image/png", Buffer.from(png()));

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

test("um lote com arquivos recusados envia os bons e nomeia os outros", async ({ page, api }) => {
	const { id, fotos } = await imovelComFotos(api, 0);
	await abrirGaleria(page, id, 0);
	await page
		.getByLabel("Selecionar fotos")
		.setInputFiles([
			fotoValida("sala.png"),
			arquivo("animacao.gif", "image/gif", Buffer.from("GIF89a")),
			arquivo("vazia.png", "image/png", Buffer.alloc(0)),
			arquivo("enorme.jpg", "image/jpeg", Buffer.alloc(10 * 1024 * 1024 + 1)),
			arquivo("quebrada.jpg", "image/jpeg", Buffer.from("sem imagem")),
			fotoValida("quarto.png"),
		]);
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (2)" })).toBeVisible();
	const alerta = page.getByRole("alert").filter({ hasText: "fotos confirmadas" });
	await expect(alerta).toBeInViewport();
	await expect(alerta).toContainText("2 de 6 fotos confirmadas");
	await expect(alerta.getByRole("listitem")).toHaveText([
		/^animacao\.gif: formato não aceito/,
		/^vazia\.png: arquivo vazio/,
		/^enorme\.jpg: passa de 10 MB/,
		/^quebrada\.jpg: Envie uma imagem|^quebrada\.jpg: A imagem está corrompida/,
	]);
	await expect(page.getByText(/Enviando \d+ de \d+/)).toHaveCount(0);
	expect(await fotos()).toHaveLength(2);
});

test("a conexão que cai para o envio e diz quais fotos faltam", async ({ page, api }) => {
	const { id, fotos } = await imovelComFotos(api, 0);
	let pedidos = 0;
	await page.route(`**/api/imoveis/${id}/fotos`, (rota) => {
		if (rota.request().method() !== "POST") return rota.continue();
		pedidos++;
		return pedidos === 2 ? rota.abort("connectionreset") : rota.continue();
	});
	await abrirGaleria(page, id, 0);
	await page
		.getByLabel("Selecionar fotos")
		.setInputFiles([
			fotoValida("um.png"),
			fotoValida("dois.png"),
			arquivo("animacao.gif", "image/gif", Buffer.from("GIF89a")),
			fotoValida("tres.png"),
		]);
	const alerta = page.getByRole("alert").filter({ hasText: "Envio interrompido" });
	await expect(alerta).toContainText("1 de 4 fotos confirmadas");
	await expect(alerta).toContainText("a conexão com o servidor caiu");
	await expect(
		alerta.getByRole("list", { name: "Faltam enviar" }).getByRole("listitem"),
	).toHaveText(["dois.png", "tres.png"]);
	await expect(alerta.getByRole("list", { name: "Recusadas" }).getByRole("listitem")).toHaveText([
		/^animacao\.gif: formato não aceito/,
	]);
	await expect(page.getByText(/Enviando \d+ de \d+/)).toHaveCount(0);
	expect(pedidos).toBe(2);
	expect(await fotos()).toHaveLength(1);
});

for (const [caso, agir, conferir] of [
	[
		"Definir capa",
		(page: Page) => cartao(page, 3).getByRole("button", { name: "Definir capa" }).click(),
		(ids: string[], originais: string[]) => {
			expect(ids).toEqual([originais[2], originais[0], originais[1]]);
		},
	],
	[
		"Posição",
		async (page: Page) => {
			const posicao = page.getByRole("spinbutton", { name: "Posição da foto 3" });
			await tocar(page, posicao);
			await page.keyboard.press("Control+A");
			await page.keyboard.type("1");
			await page.keyboard.press("Enter");
		},
		(ids: string[], originais: string[]) => {
			expect(ids).toEqual([originais[2], originais[0], originais[1]]);
		},
	],
	[
		"Arrastar",
		(page: Page) => page.getByRole("button", { name: /^Arrastar foto 3/ }).dragTo(cartao(page, 2)),
		(ids: string[], originais: string[]) => {
			expect(ids).toEqual([originais[0], originais[2], originais[1]]);
		},
	],
] as const) {
	test(`digitar o título e usar ${caso} faz as duas coisas`, async ({ page, api }) => {
		const { id, fotos } = await imovelComFotos(api, 3);
		const originais = (await fotos()).map((foto) => foto.id);
		await abrirGaleria(page, id, 3);
		// Arrastar é do computador, com as fotos lado a lado.
		if (caso === "Arrastar") await page.setViewportSize({ width: 1280, height: 800 });
		await cartao(page, 3).getByRole("textbox", { name: "Título da foto" }).fill("Varanda");
		await agir(page);
		await expect
			.poll(async () => (await fotos()).map((foto) => foto.id).join())
			.not.toBe(originais.join());
		const depois = await fotos();
		conferir(
			depois.map((foto) => foto.id),
			originais,
		);
		expect(depois.find((foto) => foto.id === originais[2])?.titulo).toBe("Varanda");
	});
}

test("digitar o título e tocar em Excluir salva o título e pede confirmação", async ({
	page,
	api,
}) => {
	const { id, fotos } = await imovelComFotos(api, 3);
	await abrirGaleria(page, id, 3);
	await cartao(page, 3).getByRole("textbox", { name: "Título da foto" }).fill("Varanda");
	await cartao(page, 3).getByRole("button", { name: "Excluir" }).click();
	await expect(page.getByRole("dialog", { name: "Excluir 1 foto(s)?" })).toBeVisible();
	await expect.poll(async () => (await fotos())[2]?.titulo).toBe("Varanda");
});

/**
 * Segura as atualizações da página que a galeria pede depois de gravar.
 *
 * @returns Quantas estão seguras, e como soltar todas.
 */
async function segurarAtualizacao(page: Page, id: string) {
	const presas: (() => void)[] = [];
	let segurando = true;
	await page.route(
		(url) => url.pathname === `/imovel/${id}/midia`,
		async (rota) => {
			if (segurando) await new Promise<void>((soltar) => presas.push(soltar));
			await rota.continue();
		},
	);
	return {
		presas: () => presas.length,
		soltar: () => {
			segurando = false;
			for (const soltar of presas) soltar();
		},
	};
}

test("a atualização da galeria não apaga o título que está sendo digitado", async ({
	page,
	api,
}) => {
	const { id, fotos } = await imovelComFotos(api, 1);
	await abrirGaleria(page, id, 1);
	const titulo = cartao(page, 1).getByRole("textbox", { name: "Título da foto" });
	const atualizacao = await segurarAtualizacao(page, id);
	await titulo.fill("Quintal");
	await titulo.blur();
	await expect.poll(atualizacao.presas).toBeGreaterThan(0);

	// A pessoa já digita outro título quando a página recebe o primeiro.
	await titulo.fill("Jardim");
	atualizacao.soltar();
	await expect(page.getByRole("img", { name: "Quintal" })).toBeVisible();
	await expect(titulo).toHaveValue("Jardim");
	await expect(titulo).toBeFocused();
	await titulo.blur();
	await expect.poll(async () => (await fotos())[0]?.titulo).toBe("Jardim");
});

test("voltar ao título anterior antes de a galeria atualizar também salva", async ({
	page,
	api,
}) => {
	const { id, fotos } = await imovelComFotos(api, 1);
	await abrirGaleria(page, id, 1);
	const titulo = cartao(page, 1).getByRole("textbox", { name: "Título da foto" });
	const atualizacao = await segurarAtualizacao(page, id);
	await titulo.fill("Quintal");
	await titulo.blur();
	await expect.poll(async () => (await fotos())[0]?.titulo).toBe("Quintal");
	await titulo.fill("");
	await titulo.blur();
	await expect.poll(async () => (await fotos())[0]?.titulo ?? "").toBe("");
	atualizacao.soltar();
	await expect(titulo).toHaveValue("");
});

test("o aviso do título aparece onde a pessoa está, e a falha dele não se perde", async ({
	page,
	api,
}) => {
	const { id, fotos } = await imovelComFotos(api, 4);
	await abrirGaleria(page, id, 4);
	const titulo = cartao(page, 4).getByRole("textbox", { name: "Título da foto" });
	await titulo.fill("Quintal");
	await titulo.blur();
	await expect(page.getByRole("status").filter({ hasText: "Título salvo." })).toBeInViewport();

	// O título falha, a troca de capa seguinte dá certo: os dois resultados ficam na tela.
	await page.route(`**/api/imoveis/${id}/fotos/*`, (rota) =>
		/\/fotos\/[0-9a-f-]{36}$/.test(rota.request().url()) ?
			rota.fulfill({
				status: 500,
				contentType: "application/json",
				body: JSON.stringify({ sucesso: false, mensagem: "Falha ao gravar o título." }),
			})
		:	rota.continue(),
	);
	await titulo.fill("Jardim");
	await cartao(page, 4).getByRole("button", { name: "Definir capa" }).click();
	await expect(
		page.getByRole("status").filter({ hasText: "Ordem e capa atualizadas." }),
	).toBeInViewport();
	await expect(
		page.getByRole("alert").filter({ hasText: "Falha ao gravar o título." }),
	).toBeInViewport();
	expect((await fotos())[0]?.titulo).toBe("Quintal");

	// Salvar de novo o mesmo título tira a falha dele da tela.
	await page.unrouteAll();
	const mesmoTitulo = cartao(page, 1).getByRole("textbox", { name: "Título da foto" });
	await expect(mesmoTitulo).toHaveValue("Jardim");
	await mesmoTitulo.focus();
	await mesmoTitulo.blur();
	await expect(page.getByRole("status").filter({ hasText: "Título salvo." })).toBeInViewport();
	await expect(page.getByText("Falha ao gravar o título.")).toHaveCount(0);
	expect((await fotos())[0]?.titulo).toBe("Jardim");

	await page.route("**/fotos/ordem", (rota) => rota.abort("connectionreset"));
	await cartao(page, 2).getByRole("button", { name: "Definir capa" }).click();
	await expect(page.getByText("A conexão com o servidor caiu.", { exact: true })).toBeInViewport();
	await page.getByRole("button", { name: "Fechar aviso" }).click();
	await expect(page.getByText("A conexão com o servidor caiu.")).toHaveCount(0);
});

test("digitar a posição e tocar em Definir capa faz as duas coisas", async ({ page, api }) => {
	const {
		originais: [primeira, segunda, terceira],
		ordem,
	} = await tresFotosLadoALado(page, api);
	const liberar = await segurarOrdem(page);
	await digitarPosicao(page, 3, 1);
	await tocar(page, cartao(page, 2).getByRole("button", { name: "Definir capa" }));
	liberar();
	// A terceira vai para a frente e depois a segunda vira a capa.
	await expect.poll(ordem).toEqual([segunda, terceira, primeira]);
	await expect(page.getByRole("status").filter({ hasText: "Ordem e capa" })).toBeVisible();
});

test("digitar a posição e tocar em Excluir salva a ordem e pede confirmação", async ({
	page,
	api,
}) => {
	const {
		originais: [primeira, , terceira],
		ordem,
	} = await tresFotosLadoALado(page, api);
	const liberar = await segurarOrdem(page);
	await digitarPosicao(page, 3, 1);
	await tocar(page, cartao(page, 2).getByRole("button", { name: "Excluir" }));
	const dialogo = page.getByRole("dialog", { name: "Excluir 1 foto(s)?" });
	await expect(dialogo).toBeVisible();
	await dialogo.getByRole("button", { name: "Confirmar exclusão" }).click();
	liberar();
	// Sai a foto do cartão tocado, e a nova ordem vale para as que ficam.
	await expect.poll(ordem).toEqual([terceira, primeira]);
});

test("digitar a posição e tocar noutro campo ou numa caixa não perde o toque", async ({
	page,
	api,
}) => {
	const {
		originais: [primeira, segunda, terceira],
		ordem,
	} = await tresFotosLadoALado(page, api);
	let liberar = await segurarOrdem(page);
	await digitarPosicao(page, 3, 1);
	const titulo = cartao(page, 2).getByRole("textbox", { name: "Título da foto" });
	await tocar(page, titulo);
	await expect(titulo).toBeFocused();
	liberar();
	await expect.poll(ordem).toEqual([terceira, primeira, segunda]);
	await expect(cartao(page, 1).getByRole("button", { name: "Definir capa" })).toBeDisabled();

	await page.unrouteAll();
	liberar = await segurarOrdem(page);
	await digitarPosicao(page, 3, 2);
	const caixa = page.getByRole("checkbox", { name: "Selecionar foto 1" });
	await tocar(page, caixa);
	await expect(caixa).toBeChecked();
	liberar();
	await expect.poll(ordem).toEqual([terceira, segunda, primeira]);
	// Salvar a posição não desfaz a seleção que a pessoa fez.
	await expect(cartao(page, 2).getByRole("textbox", { name: "Título da foto" })).toBeVisible();
	await expect(caixa).toBeChecked();
});

test("a posição que não foi salva é avisada e não volta na ação seguinte", async ({
	page,
	api,
}) => {
	const {
		originais: [primeira, segunda, terceira],
		ordem,
	} = await tresFotosLadoALado(page, api);
	let pedidos = 0;
	await page.route("**/fotos/ordem", (rota) =>
		++pedidos === 1 ? rota.abort("connectionreset") : rota.continue(),
	);
	await digitarPosicao(page, 3, 1);
	await tocar(page, cartao(page, 2).getByRole("button", { name: "Definir capa" }));
	await expect.poll(ordem).toEqual([segunda, primeira, terceira]);
	await expect(page.getByRole("alert").filter({ hasText: "A ordem não foi salva" })).toBeVisible();
});
