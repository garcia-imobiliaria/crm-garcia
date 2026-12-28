import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { sair } from "../fixtures";

import { capturar, entrar, expect, test } from "./apoio";

/** Pausa para o passo ser lido na gravação. */
const ESPERA_MS = 700;

test("a gestão recusa com um motivo e o corretor o lê", async ({ page, api }) => {
	const titulo = "Casa de esquina em Tambaú";
	const { id } = checked(
		await (
			await api.como("gerente")
		).post(
			"/api/imoveis",
			buildProperty({
				titulo,
				tipo_imovel: "casa",
				finalidade: "venda",
				valor_venda: 580_000,
				visivel_corretores: true,
			}),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const corretor = await api.como("corretor");
	expect((await corretor.put(`/api/imoveis/${id}`, { valor_venda: 450_000 })).status).toBe(202);

	await entrar(page, "gerente");
	await page.goto("/solicitacoes-edicao");
	await capturar(page, "1 solicitacao pendente");
	const cartao = page.getByRole("article").filter({ hasText: titulo });
	await cartao.getByRole("button", { name: "Recusar" }).click();
	await page
		.getByRole("textbox", { name: "Motivo da recusa" })
		.fill("O proprietário ainda não autorizou o novo valor.");
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "2 motivo da recusa");
	await page.getByRole("button", { name: "Recusar solicitação" }).click();
	await expect(cartao).toHaveCount(0);
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "3 confirmacao");

	await sair(page);
	await entrar(page, "corretor");
	await page.goto("/solicitacoes");
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "4 decisao nova");
	await page.getByRole("link", { name: /Acompanhar solicitações de alteração/ }).click();
	await expect(cartao.getByText("Nova", { exact: true })).toBeVisible();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "5 motivo para o corretor");
});
