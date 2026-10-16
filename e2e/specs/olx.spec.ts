import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

test("o Grupo OLX lista os imóveis marcados para portais com os ajustes necessários", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const marcado = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda", publicar_portais: true }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const naoMarcado = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda", publicar_portais: false }),
		),
		201,
		propertyCreatedResponse,
	).dados;

	await entrar(page, "gerente");
	await page.getByRole("link", { name: "Grupo OLX" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Grupo OLX" })).toBeVisible();

	const cartao = page.getByRole("article").filter({ hasText: marcado.codigo_referencia ?? "" });
	await expect(cartao.getByRole("heading", { level: 2, name: marcado.titulo ?? "" })).toBeVisible();
	await expect(cartao.getByText(/ajuste\(s\)/)).toBeVisible();
	await expect(
		cartao.getByText("São necessárias pelo menos cinco fotos para o portal."),
	).toBeVisible();
	await expect(cartao.getByRole("link", { name: "Revisar imóvel" })).toHaveAttribute(
		"href",
		`/imovel/${marcado.id}/editar`,
	);
	await expect(page.getByRole("heading", { level: 2, name: naoMarcado.titulo ?? "" })).toBeHidden();
	// Com ajustes pendentes, o arquivo de revisão não pode ser baixado.
	await expect(page.getByRole("button", { name: "Baixar XML para revisão" })).toBeDisabled();
});

test("só administrador e gerente acessam o Grupo OLX", async ({ page }) => {
	await entrar(page, "corretor");
	await page.goto("/integracoes/grupo-olx");
	// Sem acesso: a página restrita não aparece e a pessoa cai na listagem de imóveis.
	await expect.poll(() => new URL(page.url()).pathname).toBe("/");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
});
