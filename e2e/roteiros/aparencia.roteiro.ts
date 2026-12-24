import { capturar, entrar, expect, test } from "./apoio";

import type { Page } from "@playwright/test";

/**
 * Abre o menu Aparência; no celular, abre antes a gaveta.
 *
 * @param page - Página do roteiro.
 */
async function abrirAparencia(page: Page): Promise<void> {
	const gaveta = page.getByRole("button", { name: "Abrir menu" });
	if (await gaveta.isVisible()) await gaveta.click();
	await page.getByRole("button", { name: "Aparência" }).click();
	await expect(page.getByRole("menu", { name: "Aparência" })).toBeVisible();
}

/**
 * Marca uma opção do menu Aparência e volta à página; no celular, fecha a gaveta.
 *
 * @param page - Página do roteiro.
 * @param opcao - Nome da opção.
 */
async function escolher(page: Page, opcao: string): Promise<void> {
	await abrirAparencia(page);
	await page.getByRole("menuitemradio", { name: opcao }).click();
	await expect(page.getByRole("menu")).toBeHidden();
	const fechar = page.getByRole("button", { name: "Fechar menu" });
	if (await fechar.isVisible()) await fechar.click();
	await expect(page.getByRole("dialog")).toBeHidden();
}

test("menu Aparência: tema e densidade na lista de contatos", async ({ page }) => {
	await page.emulateMedia({ colorScheme: "light" });
	await entrar(page, "gerente");
	const aviso = page.getByRole("button", { name: "Fechar aviso" });
	if (await aviso.count()) await aviso.click();
	await page.goto("/contatos");
	await expect(page.locator(".crm-contact-card").first()).toBeVisible();
	await capturar(page, "claro confortavel");

	await abrirAparencia(page);
	await capturar(page, "menu aberto");
	await page.getByRole("menuitemradio", { name: "Compacta" }).click();
	const fechar = page.getByRole("button", { name: "Fechar menu" });
	if (await fechar.isVisible()) await fechar.click();
	await expect(page.getByRole("dialog")).toBeHidden();
	await capturar(page, "claro compacta");

	await escolher(page, "Escuro");
	await capturar(page, "escuro compacta");

	await escolher(page, "Confortável");
	await capturar(page, "escuro confortavel");

	await abrirAparencia(page);
	await capturar(page, "menu aberto escuro");
});
