import { galleryResponse, propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, png } from "@crm/testing";

import { mapaLocal } from "../support/mapa-local";

import { capturar, entrar, expect, test } from "./apoio";

/** Tempo com uma página parada na API, para o carregamento aparecer na gravação. */
const ESPERA_MS = 400;

test("enviar um imóvel: da busca do corretor à página que o cliente abre", async ({
	page,
	context,
	api,
	segurarNaApi,
}) => {
	const gerente = await api.como("gerente");
	const titulo = "Apartamento com varanda em Manaíra";
	const { dados } = checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({
				tipo_imovel: "apartamento",
				finalidade: "aluguel",
				titulo,
				descricao:
					"Três quartos, um deles suíte, sala com varanda e uma vaga. A duas quadras da praia de Manaíra.",
				bairro: "Manaíra",
				logradouro: "Avenida João Maurício",
				numero: "1200",
				cidade: "João Pessoa",
				latitude: -7.097,
				longitude: -34.836,
				area_util: 92,
				area_total: 108,
				quartos: 3,
				suites: 1,
				banheiros: 2,
				vagas_garagem: 1,
				valor_aluguel: 2_800,
				valor_condominio: 550,
				mostrar_valor_site: true,
			}),
			visivel_corretores: true,
			publicado_site: true,
		}),
		201,
		propertyCreatedResponse,
	);
	for (const rgb of [
		[120, 150, 175],
		[180, 150, 120],
	] satisfies [number, number, number][]) {
		checked(
			await gerente.upload(`/api/imoveis/${dados.id}/fotos`, png({ rgb }), "image/png"),
			201,
			galleryResponse,
		);
	}

	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await mapaLocal(page, { limites: { north: -6, south: -8, east: -34, west: -36 } });
	await entrar(page, "corretor");
	await page.goto("/contatos");

	// A lista, do menu até os imóveis.
	const lista = await segurarNaApi("/api/imoveis");
	const imoveis = page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Imóveis" });
	// No celular o menu fica numa gaveta.
	if (!(await imoveis.isVisible()))
		await page.getByRole("button", { name: /menu/i }).first().click();
	await imoveis.click();
	await lista.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "1 carregando a lista");
	await lista.liberar();
	await expect(page.getByText(/imóveis nesta região/)).toBeVisible();
	await capturar(page, "2 lista");

	await page.getByRole("button", { name: "Filtros avançados" }).click();
	await page.getByRole("combobox", { name: "Finalidade" }).selectOption("aluguel");
	await page.getByRole("textbox", { name: "Bairro" }).fill("Manaíra");
	await page.getByRole("combobox", { name: "Tipo" }).selectOption("apartamento");
	await page.getByRole("spinbutton", { name: "Quartos (mínimo)" }).fill("3");
	await page.getByRole("combobox", { name: "No site" }).selectOption("true");
	await capturar(page, "3 filtros");
	await page.getByRole("button", { name: "Aplicar filtros" }).click();

	const resultados = page.getByRole("region", { name: "Imóveis encontrados" });
	await expect(resultados).toHaveAttribute("aria-busy", "false");
	const cartao = resultados.getByRole("link", { name: new RegExp(titulo) });
	await expect(cartao.getByRole("img", { name: "No site" })).toBeVisible();
	await capturar(page, "4 resultados");

	const ficha = await segurarNaApi(`/api/imoveis/${dados.id}`);
	await cartao.click();
	await ficha.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "5 carregando a ficha");
	await ficha.liberar();
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	await capturar(page, "6 ficha");

	await page.getByRole("button", { name: "Compartilhar" }).first().click();
	await expect(page.getByRole("menuitem", { name: "WhatsApp" })).toBeVisible();
	await capturar(page, "7 compartilhar");
	await page.getByRole("menuitem", { name: "Copiar link" }).click();
	await expect(page.getByText("Link copiado!")).toBeVisible();
	await capturar(page, "8 link copiado");
	const link = await page.evaluate(() => navigator.clipboard.readText());

	// O cliente não tem conta: sem a sessão, abre o link que recebeu.
	await context.clearCookies();
	// Sem captura de carregamento aqui: a página pública só pinta quando os dados chegam.
	await page.goto(link);
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	await capturar(page, "9 cliente pagina");
	await page.getByRole("link", { name: "Agendar uma visita" }).scrollIntoViewIfNeeded();
	await capturar(page, "10 cliente preco e visita");
});
