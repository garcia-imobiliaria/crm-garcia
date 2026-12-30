import {
	contactWriteResponse,
	formOptions,
	propertyCreatedResponse,
	propertyDetailResponse,
} from "@crm/shared";
import { buildContact, buildProperty, checked, presente } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";

test("venda em lote exige todos os valores, respeita perfis e não fecha parcialmente", async ({
	api,
}) => {
	const gerente = await api.como("gerente");
	const casas = [];
	for (const nome of ["Casa A", "Casa B"]) {
		const casa = checked(
			await gerente.post(
				"/api/imoveis",
				buildProperty({
					titulo: nome,
					finalidade: "venda",
					latitude: -7.0002,
					longitude: -34.9998,
				}),
			),
			201,
			propertyCreatedResponse,
		).dados;
		casas.push(
			checked(await gerente.get(`/api/imoveis/${casa.id}`), 200, propertyDetailResponse).dados,
		);
	}
	const id = crypto.randomUUID(),
		area = {
			id,
			versao: 0,
			nome: "Venda integrada",
			cor: "#ff0000",
			pasta: "",
			opacidade: 100,
			compartilhada: false,
			pontos: [
				[-35, -7],
				[-34.999, -7],
				[-35, -7.001],
			],
			imoveis: casas.map((item) => item.id),
		};
	expect((await gerente.post("/api/mapeamento", area)).status).toBe(200);
	const contatos = formOptions.parse((await gerente.get("/api/opcoes-cadastro")).json).contatos;
	const comprador = presente(contatos[0], "comprador").id;
	const venda = {
		versao: 1,
		data: "2026-01-20",
		comprador,
		imoveis: casas.map((item) => ({
			id: item.id,
			valor: 150000.12,
			atualizado_em: item.atualizado_em,
		})),
	};
	for (const perfil of ["corretor", "marketing", "financeiro"] as const)
		expect((await (await api.como(perfil)).post(`/api/mapeamento/${id}/venda`, venda)).status).toBe(
			403,
		);
	expect(
		(await gerente.post(`/api/mapeamento/${id}/venda`, { ...venda, comprador: "" })).status,
	).toBe(400);
	expect((await gerente.post(`/api/mapeamento/${crypto.randomUUID()}/venda`, venda)).status).toBe(
		404,
	);
	expect(
		(
			await gerente.post(`/api/mapeamento/${id}/venda`, {
				...venda,
				imoveis: venda.imoveis.slice(0, 1),
			})
		).status,
	).toBe(409);
	const invalida = {
		...venda,
		imoveis: venda.imoveis.map((item, indice) =>
			indice ? { ...item, atualizado_em: "2000-01-01T00:00:00Z" } : item,
		),
	};
	expect((await gerente.post(`/api/mapeamento/${id}/venda`, invalida)).status).toBe(409);
	for (const casa of casas)
		expect(
			checked(await gerente.get(`/api/imoveis/${casa.id}`), 200, propertyDetailResponse).dados
				.status,
		).toBe("disponivel");
	const individual = {
		...venda,
		modo: "imoveis",
		comprador: undefined,
		imoveis: venda.imoveis.map((item, indice) => ({
			...item,
			comprador: presente(contatos[indice], "comprador individual").id,
		})),
	};
	expect(
		(
			await gerente.post(`/api/mapeamento/${id}/venda`, {
				...individual,
				imoveis: individual.imoveis.map((item, indice) =>
					indice ? { ...item, comprador: crypto.randomUUID() } : item,
				),
			})
		).status,
	).toBe(400);
	const respostas = await Promise.all([
		gerente.post(`/api/mapeamento/${id}/venda`, individual),
		gerente.post(`/api/mapeamento/${id}/venda`, individual),
	]);
	expect(respostas.map((item) => item.status).sort()).toEqual([200, 409]);
	expect((await gerente.get(`/api/mapeamento/${id}/historico`)).json).toMatchObject({
		dados: expect.arrayContaining([
			expect.objectContaining({
				dados: expect.objectContaining({
					negociacao: expect.objectContaining({
						modo: "imoveis",
						imoveis: expect.arrayContaining(
							individual.imoveis.map((item) =>
								expect.objectContaining({
									id: item.id,
									comprador: item.comprador,
									valor: item.valor,
								}),
							),
						),
					}),
				}),
			}),
		]),
	});
	for (const casa of casas) {
		const ficha = checked(
			await gerente.get(`/api/imoveis/${casa.id}`),
			200,
			propertyDetailResponse,
		).dados;
		expect(ficha.status).toBe("vendido");
		expect(ficha.fechamentos).toHaveLength(1);
		expect(ficha.publicado_site).toBe(false);
	}
	expect((await gerente.get("/api/mapeamento")).json).toMatchObject({
		dados: expect.arrayContaining([expect.objectContaining({ id, negociada: true })]),
	});
});

test("vínculo fora de 50 metros é rejeitado sem alterar ficha", async ({ api }) => {
	const gerente = await api.como("gerente");
	const casa = checked(
		await gerente.post("/api/imoveis", buildProperty({ latitude: -8, longitude: -35 })),
		201,
		propertyCreatedResponse,
	).dados;
	const area = {
		id: crypto.randomUUID(),
		versao: 0,
		nome: "Limite de distância",
		cor: "#ff0000",
		pasta: "",
		opacidade: 100,
		compartilhada: false,
		pontos: [
			[-35, -7],
			[-34.999, -7],
			[-35, -7.001],
		],
	};
	expect((await gerente.post("/api/mapeamento", area)).status).toBe(200);
	expect(
		(
			await gerente.post("/api/mapeamento", {
				...area,
				versao: 1,
				nome: "Não persistir",
				imoveis: [casa.id],
			})
		).status,
	).toBe(400);
	expect(
		(await gerente.put(`/api/mapeamento/${area.id}/imoveis`, { imovel: casa.id, incluir: true }))
			.status,
	).toBe(400);
	expect((await gerente.get("/api/mapeamento")).json).toMatchObject({
		dados: expect.arrayContaining([
			expect.objectContaining({ id: area.id, nome: area.nome, versao: 1 }),
		]),
	});
});

test("venda da área inteira não exige imóvel e valida data e valor", async ({ api, page }) => {
	const gerente = await api.como("gerente");
	const id = crypto.randomUUID();
	expect(
		(
			await gerente.post("/api/mapeamento", {
				id,
				versao: 0,
				nome: "Área sem cadastro de imóvel",
				cor: "#ff0000",
				pasta: "",
				opacidade: 100,
				compartilhada: false,
				pontos: [
					[-35, -7],
					[-34.999, -7],
					[-35, -7.001],
				],
			})
		).status,
	).toBe(200);
	// Nome próprio: os contatos semeados têm nome sorteado, que às vezes se repete na lista.
	const comprador = checked(
		await gerente.post("/api/contatos", {
			...buildContact(),
			nome: "Comprador da Área Inteira",
		}),
		201,
		contactWriteResponse,
	).dados.id;
	const venda = {
		modo: "area",
		versao: 1,
		data: "2026-01-20",
		comprador,
		valor: 120000,
		imoveis: [],
	};
	for (const alteracao of [
		{ valor: 0 },
		{ data: "2026-02-30" },
		{ data: "2999-01-01" },
		{ comprador: crypto.randomUUID() },
		{ modo: "imoveis" },
	])
		expect(
			(await gerente.post(`/api/mapeamento/${id}/venda`, { ...venda, ...alteracao })).status,
		).toBe(400);
	await entrar(page, "gerente");
	await page.goto(`/mapeamento?area=${id}`);
	await page.getByRole("button", { name: "Registrar venda da área" }).click();
	await expect(page.getByLabel("Tipo de venda")).toHaveValue("area");
	await page.getByLabel("Data da venda").fill(venda.data);
	const contato = formOptions
		.parse((await gerente.get("/api/opcoes-cadastro")).json)
		.contatos.find((item) => item.id === comprador);
	if (!contato) throw new Error("Comprador de teste ausente");
	await page.getByRole("button", { name: /^Comprador: / }).click();
	await page.getByRole("combobox", { name: "Pesquisar Comprador" }).fill(contato.nome);
	await page.getByRole("option", { name: contato.nome, exact: true }).click();
	await page.getByLabel(/Valor total da área/).fill("12000000");
	await page.getByRole("button", { name: "Adicionar comprador", exact: true }).click();
	const dialogo = page.getByRole("dialog", { name: "Novo comprador" });
	await dialogo.getByRole("button", { name: "Cancelar", exact: true }).click();
	await expect(page.getByLabel("Data da venda")).toHaveValue(venda.data);
	await page.getByRole("button", { name: "Adicionar comprador", exact: true }).click();
	const nomeNovo = `Comprador Teste ${String(Date.now())}`;
	await dialogo.getByLabel("Nome completo", { exact: true }).fill(nomeNovo);
	await dialogo.getByRole("button", { name: "Salvar contato", exact: true }).click();
	await expect(dialogo).toHaveCount(0);
	await expect(page.getByRole("button", { name: /^Comprador: / })).toContainText(nomeNovo);
	await expect(page.getByLabel(/Valor total da área/)).toHaveValue("120.000,00");

	await expectAccessible(page);
	await page.screenshot({ path: "test-results/negociacao-area-desktop.png", fullPage: true });
	await page.setViewportSize({ width: 390, height: 844 });
	await expectAccessible(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	await page.screenshot({ path: "test-results/negociacao-area-mobile.png", fullPage: true });
	const resposta = page.waitForResponse(
		(resposta) =>
			resposta.url().endsWith(`/api/mapeamento/${id}/venda`) &&
			resposta.request().method() === "POST",
	);
	await page.getByRole("button", { name: "Confirmar venda", exact: true }).click();
	expect((await resposta).status()).toBe(200);

	expect((await gerente.get("/api/mapeamento")).json).toMatchObject({
		dados: expect.arrayContaining([expect.objectContaining({ id, negociada: true })]),
	});
	expect((await gerente.post(`/api/mapeamento/${id}/venda`, venda)).status).toBe(409);
});
