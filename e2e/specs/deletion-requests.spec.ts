import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { entrar, expect, sair, test } from "../fixtures";

import type { Session } from "@crm/testing";

/**
 * Cria um imóvel do corretor e devolve o id e o título.
 *
 * @param corretor - Sessão do corretor.
 *
 * @returns O imóvel criado.
 */
async function imovelDoCorretor(corretor: Session) {
	return checked(
		await corretor.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
}

test("corretor solicita a exclusão; o gerente recusa uma e aprova outra", async ({ page, api }) => {
	const corretor = await api.como("corretor");
	const negado = await imovelDoCorretor(corretor);
	const aprovado = await imovelDoCorretor(corretor);

	await entrar(page, "corretor");
	for (const [imovel, motivo] of [
		[negado, "Cadastro duplicado"],
		[aprovado, "Proprietário desistiu"],
	] as const) {
		await page.goto(`/imovel/${imovel.id}`);
		await page.getByLabel("Motivo da solicitação (opcional)").fill(motivo);
		await page.getByRole("button", { name: "Solicitar exclusão" }).click();
		await expect(
			page.getByText("Este imóvel já tem uma solicitação de exclusão aguardando a gestão."),
		).toBeVisible();
	}

	await sair(page);
	await entrar(page, "gerente");
	await page.goto("/solicitacoes-exclusao");
	const cartaoNegado = page.getByRole("article").filter({ hasText: negado.titulo ?? "" });
	await cartaoNegado.getByRole("button", { name: "Recusar" }).click();
	const dialogo = page.getByRole("dialog", { name: "Recusar solicitação" });
	await dialogo.getByRole("textbox", { name: "Motivo da recusa" }).fill("Não está duplicado.");
	await dialogo.getByRole("button", { name: "Recusar solicitação" }).click();
	await expect(page.getByRole("link", { name: negado.titulo ?? "" })).toBeHidden();
	const cartaoAprovado = page.getByRole("article").filter({ hasText: aprovado.titulo ?? "" });
	page.once("dialog", (dialogo) => void dialogo.accept());
	await cartaoAprovado.getByRole("button", { name: "Aprovar e excluir" }).click();
	await expect(page.getByRole("link", { name: aprovado.titulo ?? "" })).toBeHidden();

	const gerente = await api.como("gerente");
	expect((await gerente.get(`/api/imoveis/${negado.id}`)).status).toBe(200);
	expect((await gerente.get(`/api/imoveis/${aprovado.id}`)).status).toBe(404);
});

test("o gerente exclui direto, sem pedido", async ({ page, api }) => {
	const imovel = await imovelDoCorretor(await api.como("corretor"));
	expect(imovel.titulo).toBeTruthy();
	await entrar(page, "gerente");
	await page.goto(`/imovel/${imovel.id}`);
	page.once("dialog", (dialogo) => void dialogo.accept());
	await page.getByRole("button", { name: "Excluir imóvel" }).click();
	await expect(page).toHaveURL((url) => url.pathname === "/");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
	await expect(page.getByRole("link", { name: imovel.titulo ?? "" })).toBeHidden();
	expect((await (await api.como("gerente")).get(`/api/imoveis/${imovel.id}`)).status).toBe(404);
});
