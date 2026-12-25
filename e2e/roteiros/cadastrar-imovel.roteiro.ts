import { png } from "@crm/testing";

import { mapaLocal } from "../support/mapa-local";

import { capturar, entrar, expect, test } from "./apoio";

/** Tempo com uma página parada na API, para o que a pessoa vê enquanto espera. */
const ESPERA_MS = 400;

/**
 * Foto de exemplo, de uma cor só, para a ordem da galeria ficar visível.
 *
 * @param name - Nome do arquivo.
 * @param rgb - Cor da foto.
 *
 * @returns O arquivo como o seletor de arquivos o recebe.
 */
function foto(name: string, rgb: [number, number, number]) {
	return { name, mimeType: "image/png", buffer: Buffer.from(png({ rgb })) };
}

test("cadastrar um imóvel com fotos: do formulário à capa escolhida", async ({
	page,
	segurarNaApi,
}) => {
	await mapaLocal(page, { limites: { north: -6, south: -8, east: -34, west: -36 } });
	await entrar(page, "corretor");
	await page.goto("/");

	await page.getByRole("link", { name: "Novo imóvel" }).click();
	const salvar = page.getByRole("button", { name: "Salvar imóvel" });
	await expect(salvar).toBeVisible();
	await capturar(page, "1 formulario");

	const rua = page.getByRole("combobox", { name: "Logradouro e número" });
	await rua.fill("Avenida Exemplo, 100");
	await rua.press("Escape");
	for (const [rotulo, valor] of [
		["Cidade", "João Pessoa"],
		["Bairro", "Bessa"],
		["UF", "PB"],
		["CEP", "58035-000"],
	] as const)
		await page.getByRole("textbox", { name: rotulo, exact: true }).fill(valor);
	await salvar.click();
	await expect(page.getByText("Informe um valor de venda maior que zero.")).toBeVisible();
	await capturar(page, "2 falta o preco");

	await page.getByRole("textbox", { name: "Valor de venda" }).fill("35000000");
	await page.getByRole("textbox", { name: /^Título do anúncio/ }).fill("Casa de exemplo no Bessa");
	await salvar.click();
	const editarMidia = page.getByRole("link", { name: "Editar mídia" });
	await expect(editarMidia).toBeVisible();
	await capturar(page, "3 imovel salvo");

	const id = new URL(page.url()).pathname.split("/").at(-1) ?? "";
	const galeria = await segurarNaApi(`/api/imoveis/${id}`);
	await editarMidia.click();
	await galeria.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "4 abrindo a galeria");
	await galeria.liberar();
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (0)" })).toBeVisible();

	const seletor = page.getByLabel("Selecionar fotos");
	await seletor.setInputFiles([
		foto("fachada.png", [120, 150, 175]),
		{ name: "animacao.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") },
		{ name: "quebrada.jpg", mimeType: "image/jpeg", buffer: Buffer.from("sem imagem") },
	]);
	await expect(page.getByRole("alert").filter({ hasText: "quebrada.jpg" })).toBeVisible();
	await expect(page.getByRole("img", { name: /foto 1$/ })).toHaveJSProperty("complete", true);
	await capturar(page, "5 tipo recusado");

	// A conexão cai no segundo envio.
	const envios = `**/api/imoveis/${id}/fotos`;
	let pedidos = 0;
	await page.route(envios, (rota) =>
		++pedidos === 2 ? rota.abort("connectionreset") : rota.continue(),
	);
	await seletor.setInputFiles([
		foto("sala.png", [180, 150, 120]),
		foto("quarto.png", [110, 160, 120]),
	]);
	await expect(page.getByRole("alert").filter({ hasText: "Envio interrompido" })).toBeVisible();
	await capturar(page, "6 envio interrompido");
	await page.unroute(envios);

	await seletor.setInputFiles([foto("quarto.png", [110, 160, 120])]);
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (3)" })).toBeVisible();
	await capturar(page, "7 galeria");

	const ultima = page.getByRole("article").nth(2);
	await ultima.getByRole("textbox", { name: "Título da foto" }).fill("Quarto");
	await ultima.getByRole("button", { name: "Definir capa" }).click();
	await expect(page.getByText("Ordem e capa atualizadas.")).toBeVisible();
	const capa = page.getByRole("article").first().getByRole("textbox", { name: "Título da foto" });
	await expect(capa).toHaveValue("Quarto");
	await capturar(page, "8 capa escolhida");
});
