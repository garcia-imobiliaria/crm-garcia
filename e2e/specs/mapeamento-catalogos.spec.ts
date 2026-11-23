import { formOptions, propertyCreatedResponse, propertyDetailResponse } from "@crm/shared";
import { buildProperty, checked, item } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";
import { mapaLocal } from "../support/mapa-local";

test("Imóveis e Arquivo separam áreas e sincronizam estoque, contorno e modalidades", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente"),
		prefixo = `AcervoContorno${String(Date.now())}`;
	const casas = [];
	for (const [titulo, latitude, longitude] of [
		["Dentro", -7.0002, -34.9998],
		["Fora", -8, -35],
		["Vendida", -7.0003, -34.9997],
	] as const) {
		const criado = checked(
			await gerente.post(
				"/api/imoveis",
				buildProperty({ titulo: prefixo + titulo, finalidade: "venda", latitude, longitude }),
			),
			201,
			propertyCreatedResponse,
		).dados;
		casas.push(
			checked(await gerente.get(`/api/imoveis/${criado.id}`), 200, propertyDetailResponse).dados,
		);
	}
	// Vértice só deste teste: o mapa mostra também as áreas que outros testes deixam no banco.
	const vertice = -7.00123;
	const pontos = [
		[-35, -7],
		[-34.999, -7],
		[-35, vertice],
	];
	const disponivel = {
		id: crypto.randomUUID(),
		versao: 0,
		nome: `${prefixo} disponível`,
		cor: "#ff0000",
		pasta: "",
		opacidade: 100,
		compartilhada: false,
		pontos,
	};
	const vendida = item(casas, 2);
	const negociada = {
		...disponivel,
		id: crypto.randomUUID(),
		nome: `${prefixo} vendida`,
		imoveis: [vendida.id],
	};
	expect((await gerente.post("/api/mapeamento", disponivel)).status).toBe(200);
	expect((await gerente.post("/api/mapeamento", negociada)).status).toBe(200);
	const comprador = item(
		formOptions.parse((await gerente.get("/api/opcoes-cadastro")).json).contatos,
	).id;
	expect(
		(
			await gerente.post(`/api/mapeamento/${negociada.id}/venda`, {
				versao: 1,
				data: "2026-01-20",
				comprador,
				imoveis: [{ id: vendida.id, valor: 190000, atualizado_em: vendida.atualizado_em }],
			})
		).status,
	).toBe(200);
	await entrar(page, "gerente");
	await mapaLocal(page);
	await page.goto(`/?busca=${prefixo}`);
	await expect(page.locator(".crm-property")).toHaveCount(2);
	await page.getByRole("button", { name: "Venda", exact: true }).click();
	await expect(page.locator(".crm-property")).toHaveCount(0);
	await page.getByRole("button", { name: "Venda", exact: true }).click();
	await expect(page.locator(".crm-property")).toHaveCount(2);
	const contorno = page
		.locator(`[data-poligono*="${String(vertice)}"]`)
		.filter({ hasText: "Selecionar contorno de teste" });
	await expect(contorno).toHaveCount(1);
	const centros = await page.locator(".crm-ferramentas-mapa button").evaluateAll((botoes) =>
		botoes.map((botao) => {
			const caixa = botao.getBoundingClientRect();
			return caixa.y + caixa.height / 2;
		}),
	);
	expect(Math.max(...centros) - Math.min(...centros)).toBeLessThan(2);
	await contorno.click();
	await expect(page.getByRole("link", { name: "Abrir área ↗" })).toHaveAttribute(
		"href",
		`/mapeamento?area=${disponivel.id}`,
	);
	await expect(page.locator(".crm-property")).toHaveCount(1);
	await page.screenshot({ path: "test-results/mapeamento-catalogo-desktop.png", fullPage: true });
	await page.goto(`/arquivo?busca=${prefixo}&status=todos`);
	await expect(page.getByRole("button", { name: "Street view", exact: true })).toBeVisible();
	const centrosArquivo = await page.locator(".crm-ferramentas-mapa button").evaluateAll((botoes) =>
		botoes.map((botao) => {
			const caixa = botao.getBoundingClientRect();
			return caixa.y + caixa.height / 2;
		}),
	);
	expect(Math.max(...centrosArquivo) - Math.min(...centrosArquivo)).toBeLessThan(2);
	await expect(page.locator(".crm-property")).toHaveCount(1);
	await page.getByRole("button", { name: "Exibir imóveis", exact: true }).click();
	await expect(page.locator(".crm-property")).toHaveCount(3);
	await expect(page.getByText("Imóvel atual", { exact: true })).toHaveCount(2);
	await expect(contorno).toHaveCount(1);
	await page.getByRole("button", { name: "Exibir mapeamento", exact: true }).click();
	await expect(contorno).toHaveCount(2);
	await page.getByRole("button", { name: "Exibir mapeamento", exact: true }).click();
	await expect(contorno).toHaveCount(1);
	await contorno.click();
	await expect(page.getByRole("link", { name: "Abrir área ↗" })).toHaveAttribute(
		"href",
		`/mapeamento?area=${negociada.id}`,
	);
	await expect(page.locator(".crm-property")).toHaveCount(2);
	await expect(page.getByRole("button", { name: "Sem coordenadas", exact: true })).toHaveCount(0);
	await expectAccessible(page);
	await page.setViewportSize({ width: 390, height: 844 });
	await expectAccessible(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	await page.screenshot({ path: "test-results/mapeamento-arquivo-mobile.png", fullPage: true });
});
