import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";
import { mapaLocal } from "../support/mapa-local";

test("ficha abre edição em página própria e oferece seleção por cartões", async ({ page, api }) => {
	const sessao = await api.como("gerente"),
		id = crypto.randomUUID();
	const casa = checked(
		await sessao.post(
			"/api/imoveis",
			buildProperty({ finalidade: "venda", latitude: -7.0002, longitude: -34.9998 }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const r = await sessao.post("/api/mapeamento", {
		id,
		versao: 0,
		nome: "Terreno da interface",
		pasta: "",
		cor: "#ff0000",
		opacidade: 100,
		compartilhada: false,
		pontos: [
			[-35, -7],
			[-34.999, -7],
			[-35, -7.001],
		],
	});
	expect(r.status).toBe(200);
	await entrar(page, "gerente");
	await page.goto("/mapeamento?area=" + id);
	await expect(page.getByRole("heading", { name: "Preços e medidas" })).toBeVisible();
	await page.getByRole("link", { name: "Editar ficha da área" }).click();
	await expect(page).toHaveURL(new RegExp("/mapeamento/" + id + "/editar"));
	await expect(page.getByLabel("Título", { exact: true })).toHaveValue("Terreno da interface");
	await expect(page.getByText("Permissão de visualizar", { exact: true })).toBeVisible();
	await expect(page.locator("select[multiple]")).toHaveCount(0);
	await expect(page.locator(".crm-form-card > header h2")).toHaveText([
		"Identificação e aparência",
		"Valor e descrição",
		"Imóveis e responsáveis",
		"Permissão de visualizar",
	]);
	await expect(page.locator("details.crm-cor-picker")).toHaveCount(2);
	await expect(page.getByRole("button", { name: "Excluir área" })).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Salvar área" })).toBeVisible();
	await expectAccessible(page);
	await page.screenshot({ path: "test-results/mapeamento-form-desktop.png", fullPage: true });
	await page.setViewportSize({ width: 390, height: 844 });
	await expectAccessible(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
		true,
	);
	await page.screenshot({ path: "test-results/mapeamento-form-mobile.png", fullPage: true });
	const opcoes = (await sessao.get(`/api/mapeamento/${id}/imoveis`)).json as {
		dados: { id: string; nome: string }[];
	};
	const imovel = opcoes.dados.find((item) => item.id === casa.id);
	if (!imovel) throw Error("Imóvel de teste ausente");
	await page.getByRole("button", { name: "Adicionar · Imóveis vinculados", exact: true }).click();
	await page
		.getByRole("combobox", { name: "Pesquisar Adicionar · Imóveis vinculados" })
		.fill(imovel.nome);
	await page.getByRole("option", { name: imovel.nome, exact: true }).click();
	await expect(
		page.getByRole("button", { name: `Remover ${imovel.nome}`, exact: true }),
	).toBeVisible();
	expect((await sessao.get(`/api/mapeamento/${id}/imoveis`)).json).toMatchObject({
		dados: expect.arrayContaining([expect.objectContaining({ id: casa.id, vinculado: false })]),
	});
	await expect(page.locator(".crm-area-imovel-unificado")).toHaveCount(1);
	await page
		.locator(".crm-area-imovel-unificado")
		.screenshot({ path: "test-results/ficha-vinculo-mobile.png" });
	await page.setViewportSize({ width: 1280, height: 800 });
	await page
		.locator(".crm-area-imovel-unificado")
		.screenshot({ path: "test-results/ficha-vinculo-desktop.png" });
	await page.getByLabel("Descrição", { exact: true }).fill("Descrição completa da área de teste.");
	await page.getByLabel("Valor", { exact: true }).fill("12000000");
	await page.getByRole("slider", { name: "Opacidade" }).fill("0");
	await expect(page.getByRole("slider", { name: "Opacidade" })).toHaveValue("0");
	await page.getByRole("slider", { name: "Opacidade" }).fill("100");
	await page.getByRole("link", { name: /Cadastrar imóvel para esta área/ }).click();
	await page.getByRole("link", { name: "← Voltar para ficha da Área" }).click();
	await expect(page).toHaveURL(new RegExp(`/mapeamento/${id}/editar$`));
	await expect(page.getByRole("textbox", { name: "Descrição", exact: true })).toHaveValue(
		"Descrição completa da área de teste.",
		{ timeout: 15000 },
	);
	await expect(
		page.getByRole("button", { name: `Remover ${imovel.nome}`, exact: true }),
	).toBeVisible();
	await page.getByRole("button", { name: "Salvar área", exact: true }).click();
	await expect(page).toHaveURL(new RegExp(`/mapeamento\\?area=${id}$`));
	await expect(
		page.getByText("Descrição completa da área de teste.", { exact: true }),
	).toBeVisible();
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.screenshot({ path: "test-results/mapeamento-ficha-desktop.png", fullPage: true });
});

test("marca o pin antes de nomear e arrasta Street view sem consumir eventos", async ({
	page,
	api,
}) => {
	await entrar(page, "gerente");
	await mapaLocal(page);
	await page.goto("/mapeamento");
	const mapa = page.locator('[data-mapa-local="true"]');
	await expect(mapa).toBeVisible();
	await page.getByRole("button", { name: "Adicionar pin", exact: true }).click();
	await expect(page.getByLabel("Nome do pin", { exact: true })).toHaveCount(0);
	await mapa.click({ position: { x: 180, y: 250 } });
	await page.getByLabel("Nome do pin", { exact: true }).fill("Pin criado no mapa");
	await page.getByRole("button", { name: "Salvar pin", exact: true }).click();
	await expect(page.getByText("Pin salvo.", { exact: true })).toBeVisible();
	const admin = await api.como("administrador");
	const antes = (await admin.get("/api/mapeamento/street-view")).json;
	await page.getByRole("button", { name: "Street view", exact: true }).scrollIntoViewIfNeeded();
	const boneco = await page.getByRole("button", { name: "Street view", exact: true }).boundingBox();
	const caixa = await mapa.boundingBox();
	if (!boneco || !caixa) throw Error("Controles não visíveis");
	await page.mouse.move(boneco.x + 10, boneco.y + 10);
	await page.mouse.down();
	await page.mouse.move(caixa.x + 200, caixa.y + 220, { steps: 8 });
	await page.mouse.up();
	await expect(page.getByText(/Street view indisponível: a ativação/)).toBeVisible();
	expect((await admin.get("/api/mapeamento/street-view")).json).toEqual(antes);
	await expect(page.getByRole("button", { name: "Imagens históricas" })).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Tela cheia", exact: true })).toBeVisible();
	await page.screenshot({ path: "test-results/mapeamento-mapa-desktop.png", fullPage: true });
});

test("pins exigem autorização, confirmação e preservam os outros registros", async ({
	api,
	page,
}) => {
	const dono = await api.como("corretor"),
		admin = await api.como("administrador"),
		gerente = await api.como("gerente");
	const rota = "/api/mapeamento/pins",
		nome = "Referência " + crypto.randomUUID();
	expect((await dono.post(rota, { nome, ponto: [-35, -7] })).status).toBe(201);
	const pin = (
		(await dono.get(rota)).json as { dados: { id: string; nome: string; editavel: boolean }[] }
	).dados.find((item) => item.nome === nome)!;
	expect(pin.editavel).toBe(true);
	const endereco = rota + "/" + pin.id;
	expect((await gerente.put(endereco, { nome: "Sem acesso" })).status).toBe(404);
	expect((await gerente.delete(endereco, { confirmar: true })).status).toBe(404);
	for (const perfil of ["marketing", "financeiro"] as const) {
		expect((await (await api.como(perfil)).put(endereco, { nome: "Sem acesso" })).status).toBe(403);
		expect((await (await api.como(perfil)).delete(endereco, { confirmar: true })).status).toBe(403);
	}
	expect((await dono.put(endereco, { nome: "" })).status).toBe(400);
	expect((await dono.delete(endereco, {})).status).toBe(400);
	expect((await dono.put(endereco, { nome: "Ponto de encontro" })).status).toBe(200);
	await entrar(page, "corretor");
	await page.goto("/mapeamento");
	await page.getByRole("button", { name: "Selecione a área", exact: true }).click();
	await page.getByRole("option", { name: "Ponto de encontro", exact: true }).click();
	await expect(page.getByLabel("Nome do pin", { exact: true })).toHaveValue("Ponto de encontro");
	await page.getByLabel("Nome do pin", { exact: true }).fill("Referência revisada");
	await page.getByRole("button", { name: "Salvar pin" }).click();
	await expect(page.getByText("Pin salvo.", { exact: true })).toBeVisible();
	expect(
		((await dono.get(rota)).json as { dados: { id: string; nome: string }[] }).dados.find(
			(item) => item.id === pin.id,
		)?.nome,
	).toBe("Referência revisada");
	const exclusoes = await Promise.all([
		admin.delete(endereco, { confirmar: true }),
		dono.delete(endereco, { confirmar: true }),
	]);
	expect(exclusoes.map((resposta) => resposta.status).sort()).toEqual([204, 404]);
	expect((await admin.put(rota + "/" + crypto.randomUUID(), { nome: "Ausente" })).status).toBe(404);
});
