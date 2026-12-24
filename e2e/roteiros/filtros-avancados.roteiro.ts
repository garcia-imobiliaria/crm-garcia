import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { mapaLocal } from "../support/mapa-local";

import { capturar, entrar, expect, test } from "./apoio";

test("filtros avançados: digitar o bairro, escolher a finalidade, aplicar e fechar", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	checked(
		await gerente.post("/api/imoveis", {
			...buildProperty({
				tipo_imovel: "apartamento",
				finalidade: "aluguel",
				titulo: "Apartamento com varanda em Manaíra",
				bairro: "Manaíra",
				valor_aluguel: 2_800,
			}),
			visivel_corretores: true,
		}),
		201,
		propertyCreatedResponse,
	);
	await mapaLocal(page);
	await entrar(page, "corretor");
	const resultados = page.getByRole("region", { name: "Imóveis encontrados" });
	await expect(resultados.getByRole("link").first()).toBeVisible();

	const filtros = page.getByRole("button", { name: "Filtros avançados", exact: true });
	await filtros.click();
	await expect(page.getByRole("button", { name: "Aplicar filtros" })).toBeVisible();
	await capturar(page, "1 painel aberto");
	await page.getByRole("textbox", { name: "Bairro" }).fill("Manaíra");
	await page.getByRole("combobox", { name: "Finalidade" }).selectOption("aluguel");
	await capturar(page, "2 bairro e finalidade");
	await page.getByRole("button", { name: "Aplicar filtros" }).click();
	await expect(resultados).toHaveAttribute("aria-busy", "false");
	await capturar(page, "3 resultados");

	await filtros.click();
	await expect(page.getByRole("button", { name: "Aplicar filtros" })).toBeVisible();
	await page.keyboard.press("Escape");
	await capturar(page, "4 depois do esc");
});
