import { capturar, entrar, expect, test } from "./apoio";

test("cadastro: criar e revogar um link, e preencher a ficha do cliente", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/cadastro");
	const garantia = page.getByLabel("Garantia do locatário");
	const criar = page.getByRole("button", { name: "Criar link" });
	const endereco = page.getByLabel("Endereço do link");

	await garantia.selectOption("caucao");
	await criar.click();
	await expect(endereco).toBeVisible();
	const link = await endereco.inputValue();
	page.on("dialog", (aviso) => void aviso.accept());
	await page.getByRole("button", { name: "Revogar" }).first().click();
	await expect(page.getByRole("listitem").filter({ hasText: "Revogado" }).first()).toBeVisible();
	await garantia.selectOption("fiador");
	await criar.click();
	await expect(endereco).not.toHaveValue(link);
	await expect(page.getByRole("button", { name: "Revogar" }).first()).toBeVisible();
	await capturar(page, "links");

	await page.goto(await endereco.inputValue());
	await page.getByLabel("Nome completo").fill("Ana Exemplo");
	await page.getByLabel("RG ou CNH").pressSequentially("ABC123");
	await page.getByLabel("Profissão").pressSequentially("Professora 2");
	await page.getByLabel("E-mail").pressSequentially("ana@exemplo");
	await page.getByLabel("E-mail").blur();
	await page.waitForTimeout(800);
	await page.getByLabel("RG ou CNH").scrollIntoViewIfNeeded();
	await capturar(page, "ficha conferida");
	await page
		.getByRole("button", { name: /^Nacionalidade/ })
		.or(page.getByLabel("Nacionalidade"))
		.first()
		.click();
	await capturar(page, "nacionalidade");
});
