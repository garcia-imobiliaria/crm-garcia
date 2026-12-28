import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked, cpf } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

import type { Session } from "@crm/testing";

/** Pausa para o passo ser lido na gravação. */
const ESPERA_MS = 700;

/**
 * Locação que começa em 2040, sem o CPF e a profissão do inquilino.
 *
 * @param sessao - Quem grava.
 *
 * @returns O contrato gravado.
 */
async function rascunho(sessao: Session) {
	const imovel = checked(
		await sessao.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "aluguel" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const dona = checked(
		await sessao.post(
			"/api/contatos",
			buildContact({ nome: "Marina Nóbrega", tipo_pessoa: "fisica", cpf: "" }),
		),
		201,
		contactWriteResponse,
	).dados;
	const pessoa = {
		tipo_pessoa: "fisica",
		tratamento: "feminino",
		nacionalidade: "Brasileira",
		estado_civil: "solteira",
		profissao: "Professora",
		endereco: "Rua Exemplo, 10",
		conjuge: null,
	};
	return checked(
		await sessao.post("/api/contratos", {
			dados: {
				modalidade: "locacao",
				titulo: "Locação de exemplo",
				imovel_id: imovel.id,
				garantia: "caucao",
				uso: "Residencial",
				locadores: [{ ...pessoa, contato_id: dona.id, nome: dona.nome, cpf: cpf() }],
				locatarios: [{ ...pessoa, contato_id: null, nome: "Luísa Prado", cpf: "", profissao: "" }],
				fiadores: [],
				testemunhas: [],
				endereco_imovel: "Rua das Acácias, 40, João Pessoa/PB",
				inicio: "2040-01-10",
				fim: "2041-01-10",
				dia_pagamento: 10,
				assinatura: "2040-01-10",
				cidade_assinatura: "João Pessoa",
				aluguel: "1500.00",
				condominio: "0",
				condominio_incluso: false,
				agua_inclusa: false,
				gas_incluso: false,
				pagamento: "pix",
				indice_reajuste: "IGP-M",
				garantia_valor: "4500.00",
				clausula_garantia: "Caução em dinheiro.",
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
}

test("abrir um contrato incompleto como corretor", async ({ page, api, segurarNaApi }) => {
	const contrato = await rascunho(await api.como("corretor"));
	await entrar(page, "corretor");
	await page.goto(`/contratos?modalidade=locacao&contrato=${contrato.id}`);
	const pagamento = page.getByText("Dia de pagamento", { exact: true });
	await pagamento.evaluate((elemento) => {
		elemento.scrollIntoView({ block: "center" });
	});
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "1 dia de pagamento");

	const configuracao = await segurarNaApi("/api/contratos/configuracao");
	await page.getByRole("link", { name: /^Editar / }).click();
	await configuracao.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "2 enquanto carrega");
	await configuracao.liberar();

	await expect(page.getByRole("heading", { level: 1, name: "Contrato de locação" })).toBeVisible();
	await page.getByRole("complementary", { name: "Documentos do contrato" }).evaluate((lateral) => {
		lateral.scrollIntoView({ block: "start" });
	});
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "3 documentos do contrato");
	await page.getByRole("button", { name: "Salvar contrato" }).click();
	await expect(page.getByRole("alert").filter({ hasText: "Luísa Prado" })).toBeVisible();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "4 aviso ao salvar");
});
