import { capturar, entrar, expect, test } from "./apoio";

/** Tempo com a lista parada na API, para o carregamento aparecer na gravação. */
const ESPERA_MS = 1500;

test("contatos: do menu até a lista", async ({ page, segurarNaApi }) => {
	await page.emulateMedia({ colorScheme: "dark" });
	await entrar(page, "gerente");
	await page.goto("/contratos");
	const lista = await segurarNaApi("/api/contatos");
	const contatos = page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Contatos" });
	// No celular o menu fica numa gaveta.
	if (!(await contatos.isVisible()))
		await page.getByRole("button", { name: /menu/i }).first().click();
	await contatos.click();
	await lista.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "esperando os contatos");
	await lista.liberar();
	await expect(page.getByRole("article").first()).toBeVisible();
	await capturar(page, "lista pronta");
	await page.waitForTimeout(ESPERA_MS / 2);

	const filtrada = await segurarNaApi("/api/contatos");
	await page.getByRole("combobox", { name: "Filtrar contatos" }).selectOption("proprietario");
	await page.getByRole("button", { name: "Filtrar" }).click();
	await filtrada.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "esperando o filtro");
	await filtrada.liberar();
	await expect(page.getByRole("link", { name: "Limpar filtros" })).toBeVisible();
	await expect(page.getByRole("article").first()).toBeVisible();
	await capturar(page, "lista filtrada");
});
