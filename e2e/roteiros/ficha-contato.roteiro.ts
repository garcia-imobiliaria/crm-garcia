import { acknowledgement, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

const PESSOA = {
	nome: "Mariana Exemplo de Albuquerque",
	tipo_pessoa: "fisica",
	telefone: "(83) 98888-1234",
	email: "mariana.exemplo@teste.example",
	cpf: "52998224725",
};

const EMPRESA = {
	nome: "Construtora Exemplo Litoral Sul Ltda",
	tipo_pessoa: "juridica",
	telefone: "(83) 3222-4567",
	email: "contato@exemplo-litoral.example",
	cnpj: "11222333000181",
};

test("contato: ficha de uma pessoa, de uma empresa e ao lado da lista", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const criar = async (corpo: typeof PESSOA | typeof EMPRESA) =>
		checked(await gerente.post("/api/contatos", corpo), 201, contactWriteResponse).dados;
	const pessoa = await criar(PESSOA);
	const empresa = await criar(EMPRESA);
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ tipo_imovel: "casa", finalidade: "venda" })),
		201,
		propertyCreatedResponse,
	).dados;
	for (const [contato, papel] of [
		[pessoa, "inquilino"],
		[pessoa, "interessado"],
		[empresa, "comprador"],
	] as const)
		checked(
			await gerente.post(`/api/contatos/${contato.id}/vinculos`, { imovel_id: imovel.id, papel }),
			200,
			acknowledgement,
		);
	await entrar(page, "gerente");
	for (const [passo, contato] of [
		["pessoa", pessoa],
		["empresa", empresa],
	] as const) {
		await page.goto(`/contatos/${contato.id}`);
		await expect(page.getByRole("heading", { level: 1, name: contato.nome })).toBeVisible();
		await page.waitForTimeout(1200);
		await capturar(page, passo);
	}
	await page.goto(`/contatos?busca=${encodeURIComponent(PESSOA.nome)}`);
	await page.getByRole("button", { name: PESSOA.nome, exact: true }).click();
	const ficha = page.getByRole("region", { name: "Detalhes do contato" });
	await expect(ficha.getByRole("heading", { level: 1, name: PESSOA.nome })).toBeVisible();
	await ficha.getByRole("heading", { level: 1 }).scrollIntoViewIfNeeded();
	await page.waitForTimeout(1200);
	await capturar(page, "ao lado da lista");
});
