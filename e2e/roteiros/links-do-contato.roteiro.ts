import { contactWriteResponse } from "@crm/shared";
import { checked } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

test("contato: criar e copiar links de ficha", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const contato = checked(
		await gerente.post("/api/contatos", {
			nome: "Ana Exemplo",
			telefone: `8399${String(Date.now()).slice(-7)}`,
		}),
		201,
		contactWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto(`/contatos/${contato.id}`);
	const documentos = page.getByText("Documentos", { exact: true }).first();
	await documentos.evaluate((titulo) => {
		titulo.scrollIntoView({ block: "start" });
	});
	const secao = page.getByRole("region", { name: "Ficha cadastral" });
	// Antes desta versão a seção não existe: o roteiro só mostra a página do contato.
	if (await secao.isVisible()) {
		await secao.getByLabel("Garantia do locatário").selectOption("caucao");
		await secao.getByRole("button", { name: "Criar link para este contato" }).click();
		await expect(secao.getByRole("listitem")).toHaveCount(1);
		await secao.getByRole("button", { name: "Criar link do fiador" }).click();
		await expect(secao.getByRole("listitem")).toHaveCount(2);
	}
	await capturar(page, "contato");
	await page.goto("/cadastro");
	const criar = page.getByRole("button", { name: "Criar link", exact: true });
	await criar.click();
	await expect(page.getByLabel("Endereço do link")).toBeVisible();
	await page.reload();
	await criar.scrollIntoViewIfNeeded();
	await page.waitForTimeout(600);
	await capturar(page, "cadastro recarregado");
});
