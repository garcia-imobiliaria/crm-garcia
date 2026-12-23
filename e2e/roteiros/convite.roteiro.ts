import { latestMessageTo, tokenDoEmail } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

test("usuários: convidar uma pessoa, que cria a própria senha", async ({ page }) => {
	const email = `ana.exemplo.${String(Date.now())}@example.com`;
	await entrar(page, "administrador");
	await page.goto("/usuarios/novo");
	await page.getByLabel("Nome", { exact: true }).fill("Ana Exemplo");
	await page.getByLabel("E-mail").fill(email);
	await capturar(page, "novo usuário");
	const enviar = page.getByRole("button", { name: "Enviar convite" });
	// Antes desta versão o administrador digitava a senha: o roteiro para no formulário.
	if (!(await enviar.isVisible())) return;
	await enviar.click();
	await expect(page.getByRole("status")).toContainText("Convite enviado");
	await page.goto("/usuarios");
	await page.getByRole("link", { name: "Editar Ana Exemplo", exact: true }).click();
	await page.getByRole("region", { name: "Acesso" }).scrollIntoViewIfNeeded();
	await capturar(page, "convite pendente");
	const token = tokenDoEmail(await latestMessageTo(email));
	await page.goto(`/convite#token=${token}`);
	await page.getByLabel("Senha", { exact: true }).fill("Senha-exemplo-123");
	await page.getByLabel("Confirmar senha").fill("Senha-exemplo-123");
	await capturar(page, "criar senha");
	await page.getByRole("button", { name: "CRIAR SENHA" }).click();
	await expect(page.getByRole("status")).toContainText("Senha criada.");
});
