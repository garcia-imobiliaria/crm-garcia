import { mapaLocal } from "../support/mapa-local";

import { capturar, entrar, expect, test } from "./apoio";

/** Tempo para a tela rolar até o campo, ou para o servidor responder. */
const ESPERA_MS = 1200;

test("salvar um imóvel com o CEP errado", async ({ page }) => {
	await mapaLocal(page, { limites: { north: -6, south: -8, east: -34, west: -36 } });
	await entrar(page, "corretor");
	await page.goto("/imovel/novo");
	const rua = page.getByRole("combobox", { name: "Logradouro e número" });
	await rua.fill("Avenida Exemplo, 100");
	await rua.press("Escape");
	for (const [rotulo, valor] of [
		["Cidade", "João Pessoa"],
		["Bairro", "Bessa"],
		["UF", "PB"],
		["CEP", "123"],
		["Valor de venda", "35000000"],
	] as const)
		await page
			.getByRole("textbox", { name: rotulo, exact: rotulo !== "Valor de venda" })
			.fill(valor);
	const salvar = page.getByRole("button", { name: "Salvar imóvel" });
	await salvar.click();
	await page.waitForTimeout(ESPERA_MS);
	await expect(page).toHaveURL(/\/imovel\/novo$/);
	await capturar(page, "cep errado");
});
