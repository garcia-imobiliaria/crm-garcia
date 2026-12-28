import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

test("o pedido de alteração mostra cada campo com o nome do formulário", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({
				titulo: "Casa com quintal no Bessa",
				tipo_imovel: "casa",
				finalidade: "venda",
				situacao: "pronto",
				quartos: 3,
				visivel_corretores: true,
				caracteristicas: ["varanda"],
				dados_complementares: { varandas: 1 },
			}),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const corretor = await api.como("corretor");
	const pedido = await corretor.put(`/api/imoveis/${imovel.id}`, {
		situacao: "em_construcao",
		quartos: 4,
		caracteristicas: ["varanda", "piscina_privativa"],
		dados_complementares: { varandas: 2, aceita_permuta: true },
	});
	expect(pedido.status).toBe(202);
	await entrar(page, "gerente");
	await page.goto("/solicitacoes-edicao");
	const cartao = page.getByRole("article").filter({ hasText: "Casa com quintal no Bessa" }).first();
	await cartao.evaluate((elemento) => {
		elemento.scrollIntoView({ block: "start" });
	});
	await capturar(page, "pedido");
});
