import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker, png, presente } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";

import type { Locator } from "@playwright/test";

import type { Api } from "../fixtures";

test("vitrine pública abre sem login @smoke", async ({ page }) => {
	await page.goto("/site");
	await expect(page).toHaveURL(/\/site$/);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	const logo = page
		.getByRole("banner")
		.getByRole("link", { name: "Garcia Imóveis — início" })
		.getByRole("img", { name: "Garcia Imóveis" });
	await expect(logo).toHaveAttribute("src", /garcia-logo-simples\.png/);

	// "A empresa" abre um menu; a seta é desenho e não entra no texto.
	const empresa = page.getByRole("banner").getByText("A empresa", { exact: true });
	await empresa.click();
	await expect(page.getByRole("banner").getByRole("link", { name: "Quem somos" })).toBeVisible();
});

test("imóvel publicado aparece na vitrine com foto e sem dados internos", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const marca = faker.string.alpha({ length: 10, casing: "lower" });
	const rua = `Rua do Segredo ${marca}`;
	const nota = `Nota interna ${marca}`;
	const base = buildProperty({
		tipo_imovel: "casa",
		finalidade: "venda",
		cidade: `Vitrine ${marca}`,
		valor_venda: 480000,
		mostrar_valor_site: true,
	});
	const publicado = checked(
		await gerente.post("/api/imoveis", {
			...base,
			logradouro: rua,
			publicado_site: true,
			dados_complementares: { observacoes_internas: nota },
		}),
		201,
		propertyCreatedResponse,
	).dados;
	const oculto = checked(
		await gerente.post("/api/imoveis", {
			...base,
			titulo: `Oculto ${marca}`,
			publicado_site: false,
		}),
		201,
		propertyCreatedResponse,
	).dados;
	expect(
		(await gerente.upload(`/api/imoveis/${publicado.id}/fotos`, png(), "image/png")).status,
	).toBe(201);
	const titulo = presente(publicado.titulo ?? undefined, "título");

	await page.goto("/site");
	await page.getByRole("textbox", { name: "Onde você quer estar?" }).fill(`Vitrine ${marca}`);
	await page.getByRole("button", { name: /Buscar imóveis/ }).click();
	const cartao = page.getByRole("link", { name: new RegExp(titulo) });
	await expect(cartao).toBeVisible();
	await expect(cartao.getByRole("img", { name: titulo })).toBeVisible();
	await expect(page.getByRole("link", { name: new RegExp(`Oculto ${marca}`) })).toBeHidden();

	await cartao.click();
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	const conteudo = (await page.content()).toLowerCase();
	expect(conteudo).not.toContain(rua.toLowerCase());
	expect(conteudo).not.toContain(nota.toLowerCase());

	await page.goto(`/site/imovel/${oculto.id}`);
	await expect(
		page.getByRole("heading", { name: "Este imóvel não está disponível na vitrine." }),
	).toBeVisible();
});

test("busca sem resultado: o contato abre o WhatsApp em outra aba", async ({ page }) => {
	await page.goto("/site?busca=nenhum-imovel-com-este-texto");
	await expect(page.getByText("Ainda não encontramos o seu próximo endereço.")).toBeVisible();
	const contato = page.getByRole("link", { name: "Conversar com a Garcia" });
	await expect(contato).toHaveAttribute("href", /^https:\/\/wa\.me\//);
	await expect(contato).toHaveAttribute("target", "_blank");
	await expect(contato).toHaveAttribute("rel", /noopener/);
});

/**
 * Contrast ratio (WCAG 2) between an element's text colour and its background, as rendered.
 *
 * @param elemento - Element whose own background is opaque.
 *
 * @returns The ratio, from 1 to 21.
 */
async function contraste(elemento: Locator) {
	return elemento.evaluate((alvo) => {
		const canais = (cor: string) => (cor.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
		const luminancia = (cor: string) => {
			const [vermelho = 0, verde = 0, azul = 0] = canais(cor).map((canal) => {
				const fracao = canal / 255;
				return fracao <= 0.039_28 ? fracao / 12.92 : ((fracao + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * vermelho + 0.7152 * verde + 0.0722 * azul;
		};
		const estilo = getComputedStyle(alvo);
		const [clara, escura] = [luminancia(estilo.color), luminancia(estilo.backgroundColor)].sort(
			(primeira, segunda) => segunda - primeira,
		);
		return ((clara ?? 0) + 0.05) / ((escura ?? 0) + 0.05);
	});
}

test("botões do site mantêm o texto legível com o mouse em cima e com foco", async ({ page }) => {
	const botoes = [
		["/site", "link", /Converse com nossa equipe/],
		["/site", "link", /Fale com a Garcia/],
		["/site", "button", /Buscar imóveis/],
		["/site/quem-somos", "link", /Falar com nossa equipe/],
	] as const;
	for (const [caminho, papel, nome] of botoes) {
		await page.goto(caminho);
		const botao = page.getByRole(papel, { name: nome });
		await botao.hover();
		await page.waitForTimeout(300);
		expect(await contraste(botao), `${nome.source} com o mouse em cima`).toBeGreaterThanOrEqual(
			4.5,
		);
		await page.mouse.move(0, 0);
		await botao.focus();
		await page.waitForTimeout(300);
		expect(await contraste(botao), `${nome.source} com foco`).toBeGreaterThanOrEqual(4.5);
	}
});

test("quem somos: o botão de contato e o link dos imóveis ficam alinhados e separados", async ({
	page,
}) => {
	await page.goto("/site/quem-somos");
	const botao = await page.getByRole("link", { name: /Falar com nossa equipe/ }).boundingBox();
	const link = await page.getByRole("link", { name: /Conhecer os imóveis/ }).boundingBox();
	if (!botao || !link) throw new Error("botão ou link fora da tela");
	expect(link.x - (botao.x + botao.width)).toBeGreaterThanOrEqual(12);
	expect(Math.abs(link.y + link.height / 2 - (botao.y + botao.height / 2))).toBeLessThanOrEqual(2);
});

test("fora da produção, o site e o painel ficam fora dos buscadores", async ({ page, request }) => {
	// Sem NEXT_PUBLIC_SITE_URL no build (só a produção tem), nada é indexado.
	for (const caminho of ["/site/robots.txt", "/robots.txt"]) {
		const robots = await request.get(caminho);
		expect(robots.status(), caminho).toBe(200);
		expect(await robots.text(), caminho).toMatch(/User-agent: \*\s+Disallow: \/\s*$/i);
	}
	expect((await request.get("/site/sitemap.xml")).status()).toBe(404);
	await page.goto("/site/quem-somos");
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("endereço desconhecido no site: a página de erro é a do site, com status 404", async ({
	page,
}) => {
	for (const caminho of ["/site/login", "/site/um/caminho/qualquer"]) {
		const resposta = await page.goto(caminho);
		expect(resposta?.status()).toBe(404);
		await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
		await expect(page.getByRole("link", { name: "Garcia Imóveis — início" })).toBeVisible();
		await expect(page).toHaveTitle(/Garcia Imóveis/);
	}
	await expectAccessible(page);
});

test("acervo que não carregou: tentar novamente abre a busca sem o filtro com erro", async ({
	page,
}) => {
	await page.goto("/site?page=abc");
	await expect(page.getByText("Não conseguimos carregar o acervo")).toBeVisible();
	await page.getByRole("button", { name: "Tentar novamente" }).click();
	await expect(page).not.toHaveURL(/page=abc/);
	await expect(page.getByText(/imóveis disponíveis/)).toBeVisible();
	await expect(page.getByText("Não conseguimos carregar o acervo")).toBeHidden();
});

test("site: contagens zeradas não aparecem no cartão nem na página", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const marca = faker.string.alpha({ length: 10, casing: "lower" });
	const titulo = `Galpão sem cômodos ${marca}`;
	const { dados } = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({
				tipo_imovel: "galpao",
				finalidade: "venda",
				titulo,
				cidade: `Galpões ${marca}`,
				quartos: 0,
				suites: 0,
				banheiros: 1,
				vagas_garagem: 0,
			}),
			publicado_site: true,
		}),
		201,
		propertyCreatedResponse,
	);

	await page.goto(`/site?busca=${encodeURIComponent(`Galpões ${marca}`)}`);
	const cartao = page.getByRole("link", { name: new RegExp(titulo) });
	await expect(cartao.getByLabel("Banheiros: 1")).toBeVisible();
	await expect(cartao.getByLabel(/^Área:/)).toBeVisible();
	await expect(cartao.getByLabel(/^(Quartos|Suítes|Vagas):/)).toHaveCount(0);

	await page.goto(`/site/imovel/${dados.id}`);
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	await expect(page.getByText("banheiros", { exact: true })).toBeVisible();
	await expect(page.getByText("m²", { exact: true })).toBeVisible();
	for (const rotulo of ["quartos", "suítes", "vagas"])
		await expect(page.getByText(rotulo, { exact: true })).toHaveCount(0);
});

test("se a página do imóvel falha, tentar de novo o busca outra vez", async ({
	page,
	api,
	segurarNaApi,
}) => {
	const gerente = await api.como("gerente");
	const { dados } = checked(
		await gerente.post("/api/imoveis", buildProperty({ publicado_site: true })),
		201,
		propertyCreatedResponse,
	);
	const imovel = await segurarNaApi(`/publico/imoveis/${dados.id}`);
	const abertura = page.goto(`/site/imovel/${dados.id}`);
	await imovel.chegou();
	await imovel.liberar(500);
	await abertura;
	const erro = page.getByRole("heading", {
		level: 1,
		name: "Não foi possível carregar esta página",
	});
	await expect(erro).toBeVisible();
	await page.getByRole("button", { name: "Tentar novamente" }).click();
	await expect(page.getByText(`CÓD. ${presente(dados.codigo_referencia)}`)).toBeVisible();
	await expect(erro).toBeHidden();
});

for (const tela of [
	{ width: 1280, height: 800 },
	{ width: 390, height: 844 },
])
	test(`o cliente vê os preços antes das fotos, sem rolar, em ${String(tela.width)} px`, async ({
		page,
		api,
	}) => {
		const gerente = await api.como("gerente");
		const { dados } = checked(
			await gerente.post("/api/imoveis", {
				...buildProperty({
					finalidade: "venda_aluguel",
					valor_venda: 620_000,
					valor_aluguel: 2_800,
					mostrar_valor_site: true,
				}),
				publicado_site: true,
			}),
			201,
			propertyCreatedResponse,
		);
		expect(
			(await gerente.upload(`/api/imoveis/${dados.id}/fotos`, png(), "image/png")).status,
		).toBe(201);
		await page.setViewportSize(tela);
		await page.goto(`/site/imovel/${dados.id}`);

		const preco = page.getByRole("group", { name: "Preço" });
		await expect(preco.getByText(/^R\$\s620\.000$/)).toBeInViewport({ ratio: 1 });
		await expect(preco.getByText(/^R\$\s2\.800$/)).toBeInViewport({ ratio: 1 });
		const fundoDoPreco = await preco.boundingBox();
		const fotos = await page.getByRole("img", { name: /— foto 1$/ }).boundingBox();
		if (!fundoDoPreco || !fotos) throw new Error("preço ou foto fora da página");
		expect(fundoDoPreco.y + fundoDoPreco.height).toBeLessThanOrEqual(fotos.y);
	});

test("preço oculto ou não informado aparece como Sob consulta, sem o valor na página", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const oculto = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({
				finalidade: "venda",
				valor_venda: 731_000,
				valor_condominio: 0,
				mostrar_valor_site: false,
			}),
			publicado_site: true,
		}),
		201,
		propertyCreatedResponse,
	).dados;
	// Só temporada: o topo não fica sem resposta sobre o preço.
	const temporada = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({ finalidade: "temporada", valor_temporada: 350 }),
			publicado_site: true,
		}),
		201,
		propertyCreatedResponse,
	).dados;

	for (const { id } of [oculto, temporada]) {
		await page.goto(`/site/imovel/${id}`);
		await expect(
			page.getByRole("group", { name: "Preço" }).getByText("Sob consulta"),
		).toBeVisible();
	}
	await page.goto(`/site/imovel/${oculto.id}`);
	expect(await page.content()).not.toMatch(/731[.,]?000/);
});

test("a prévia do link traz o tipo, os quartos e o lugar, sem preço", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const { dados } = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({
				tipo_imovel: "sala_comercial",
				finalidade: "venda",
				valor_venda: 480_000,
				mostrar_valor_site: true,
				quartos: 1,
				bairro: "Tambaú",
				cidade: "João Pessoa",
			}),
			publicado_site: true,
		}),
		201,
		propertyCreatedResponse,
	);
	await page.goto(`/site/imovel/${dados.id}`);
	const previa =
		"Sala comercial com 1 quarto em Tambaú, João Pessoa. Conheça os detalhes e fale com a Garcia.";
	for (const meta of ['meta[name="description"]', 'meta[property="og:description"]'])
		await expect(page.locator(meta)).toHaveAttribute("content", previa);
});

/** Imóvel publicado, com a foto pedida, criado pela gestão. */
async function publicarComFoto(
	api: Api,
	foto: Uint8Array,
	dados: Parameters<typeof buildProperty>[0] = {},
) {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({ finalidade: "venda", valor_venda: 480_000 }),
			mostrar_valor_site: true,
			publicado_site: true,
			...dados,
		}),
		201,
		propertyCreatedResponse,
	).dados;
	expect((await gerente.upload(`/api/imoveis/${imovel.id}/fotos`, foto, "image/png")).status).toBe(
		201,
	);
	return { gerente, imovel };
}

test("as fotos do site chegam no tamanho da tela e somem quando o imóvel sai do site", async ({
	page,
	api,
	request,
}) => {
	const { gerente, imovel } = await publicarComFoto(
		api,
		png({ width: 1600, height: 900, noise: true }),
	);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/site/imovel/${imovel.id}`);
	const foto = page.getByRole("img", { name: /— foto 1$/ });
	await expect(foto).toBeVisible();
	const endereco = new URL(
		await foto.evaluate((imagem) => (imagem as HTMLImageElement).currentSrc),
	);
	const largura = Number(endereco.searchParams.get("w"));
	expect(largura).toBeGreaterThanOrEqual(390);
	expect(largura).toBeLessThan(1600);

	const pedir = (consulta: string, headers = {}) =>
		request.get(`${endereco.pathname}${consulta}`, { headers });
	const menor = await pedir("?w=640");
	expect(menor.status()).toBe(200);
	expect(menor.headers()["content-type"]).toBe("image/webp");
	expect(menor.headers()["cache-control"]).toBe("private, max-age=86400");
	// Sem largura, a rota entrega a foto como o CRM a guardou.
	const inteira = await pedir("");
	expect(inteira.status()).toBe(200);
	expect(inteira.headers()["content-type"]).toBe("image/jpeg");
	expect((await menor.body()).length).toBeLessThan((await inteira.body()).length / 2);
	const etiqueta = presente(menor.headers().etag, "etag");
	expect((await pedir("?w=640", { "If-None-Match": etiqueta })).status()).toBe(304);
	for (const invalida of ["?w=641", "?w=abc", "?w="])
		expect((await pedir(invalida)).status(), invalida).toBe(400);

	expect((await gerente.put(`/api/imoveis/${imovel.id}`, { publicado_site: false })).status).toBe(
		200,
	);
	for (const consulta of ["", "?w=640"])
		expect((await pedir(consulta)).status(), consulta).toBe(404);
	expect((await pedir("?w=640", { "If-None-Match": etiqueta })).status()).toBe(404);
});

test("no celular, a barra de contato acompanha a página e não cobre o rodapé", async ({
	page,
	api,
}) => {
	const { imovel } = await publicarComFoto(api, png());
	await page.setViewportSize({ width: 390, height: 844 });
	for (const caminho of ["/site", `/site/imovel/${imovel.id}`]) {
		await page.goto(caminho);
		const barra = page.getByRole("navigation", { name: "Contato rápido" });
		const whatsapp = barra.getByRole("link", { name: "Chamar no WhatsApp" });
		await expect(whatsapp).toBeInViewport({ ratio: 1 });
		await expect(whatsapp).toHaveAttribute("href", /^https:\/\/wa\.me\/5583998965113/);
		await expect(barra.getByRole("link", { name: "Ligar" })).toHaveAttribute(
			"href",
			"tel:+558332264440",
		);
		if (caminho !== "/site")
			expect(decodeURIComponent((await whatsapp.getAttribute("href")) ?? "")).toContain(
				presente(imovel.codigo_referencia),
			);
		const fim = page.getByRole("contentinfo").getByText(/Valores e disponibilidade sujeitos/);
		await page.evaluate(() => {
			window.scrollTo(0, document.documentElement.scrollHeight);
		});
		await expect(whatsapp).toBeInViewport({ ratio: 1 });
		const texto = presente((await fim.boundingBox()) ?? undefined);
		const topo = presente((await barra.boundingBox()) ?? undefined).y;
		expect(texto.y + texto.height).toBeLessThanOrEqual(topo);
	}
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(page.getByRole("navigation", { name: "Contato rápido" })).toBeHidden();
});

test("os botões de preço da ficha mostram e mudam o que o site mostra", async ({ page, api }) => {
	const { imovel } = await publicarComFoto(api, png());
	const oculto = (await publicarComFoto(api, png(), { mostrar_valor_site: false })).imovel;
	await entrar(page, "gerente");
	const venda = page.getByRole("switch", { name: "Exibir preço de venda" });
	const precoNoSite = async (id: string) => {
		await page.goto(`/site/imovel/${id}`);
		return page
			.getByRole("group", { name: "Preço" })
			.getByText(/480\.000/)
			.count();
	};

	// Ninguém mexeu: o site mostra o preço e o botão diz isso.
	await page.goto(`/imovel/${imovel.id}`);
	await expect(venda).toBeChecked();
	await venda.click();
	await expect(venda).not.toBeChecked();
	expect(await precoNoSite(imovel.id)).toBe(0);

	// O imóvel que escondia todos os preços volta a mostrar só o que foi ligado.
	await page.goto(`/imovel/${oculto.id}`);
	await expect(venda).not.toBeChecked();
	await venda.click();
	await expect(venda).toBeChecked();
	await expect(page.getByRole("switch", { name: "Exibir preço de locação" })).not.toBeChecked();
	expect(await precoNoSite(oculto.id)).toBe(1);
});

test("abrir o imóvel e tocar no contato aparecem na ficha do painel", async ({ page, api }) => {
	const { imovel } = await publicarComFoto(api, png({ width: 640, height: 480 }));
	const enviado = () =>
		page.waitForResponse((resposta) => new URL(resposta.url()).pathname === "/site/acessos");
	const contarAoAbrir = async (abrir: () => Promise<unknown>) => {
		const resposta = enviado();
		await abrir();
		expect((await resposta).status()).toBe(204);
	};
	await contarAoAbrir(() => page.goto(`/site/imovel/${imovel.id}`));
	await contarAoAbrir(() => page.reload());
	// O botão do cabeçalho também é um contato sobre este imóvel; a conversa em si não abre no teste.
	await page.evaluate(() => {
		document.addEventListener("click", (evento) => {
			evento.preventDefault();
		});
	});
	await contarAoAbrir(() => page.getByRole("link", { name: /Fale com a Garcia/ }).click());

	await entrar(page, "gerente");
	await page.goto(`/imovel/${imovel.id}`);
	const site = page.getByRole("article").filter({ hasText: "Site da imobiliária" });
	await expect(site.getByRole("group", { name: "Total" })).toHaveText(
		/Visualizações\s*2\s*Cliques de contato\s*1/,
	);
	await expect(site.getByRole("group", { name: "Últimos 30 dias" })).toHaveText(
		/Visualizações\s*2\s*Cliques de contato\s*1/,
	);
	await expect(site.getByText(/^Contando desde \d{2}\/\d{2}\/\d{4}\.$/)).toBeVisible();
	await expect(page.getByText("As visitas pelo Grupo OLX ainda não são medidas.")).toBeVisible();
});

test("no celular, o Google Maps só é chamado depois do toque em Ver no mapa", async ({
	page,
	api,
}) => {
	const { imovel } = await publicarComFoto(api, png({ width: 640, height: 480 }), {
		latitude: -7.0931,
		longitude: -34.8437,
	});
	const chamadas: string[] = [];
	page.on("request", (pedido) => {
		if (new URL(pedido.url()).hostname.endsWith("googleapis.com")) chamadas.push(pedido.url());
	});
	await page.setViewportSize({ width: 390, height: 844 });
	for (const caminho of ["/site", `/site/imovel/${imovel.id}`]) {
		chamadas.length = 0;
		await page.goto(caminho);
		const abrir = page.getByRole("button", { name: "Ver no mapa" });
		await expect(abrir).toBeVisible();
		await page.waitForLoadState("networkidle");
		expect(chamadas, caminho).toEqual([]);
		await abrir.click();
		await expect(abrir).toBeHidden();
		await expect.poll(() => chamadas.length, { message: caminho }).toBeGreaterThan(0);
	}
	// No computador o mapa continua abrindo sozinho.
	await page.setViewportSize({ width: 1280, height: 800 });
	chamadas.length = 0;
	await page.goto("/site");
	await expect.poll(() => chamadas.length).toBeGreaterThan(0);
	await expect(page.getByRole("button", { name: "Ver no mapa" })).toBeHidden();
});
