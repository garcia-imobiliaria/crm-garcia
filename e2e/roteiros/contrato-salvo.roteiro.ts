import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildDocumentPdf, buildProperty, checked, cpf } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

import type { Locator } from "@playwright/test";

/**
 * Põe um elemento no meio da tela antes da captura.
 *
 * @param alvo - Elemento.
 */
async function centralizar(alvo: Locator): Promise<void> {
	await alvo.evaluate((elemento) => {
		elemento.scrollIntoView({ block: "center" });
	});
}

test("reabrir um contrato com arquivo, mudar o aluguel e salvar", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "aluguel" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const pessoa = async (nome: string, estadoCivil: string) => {
		const contato = checked(
			await gerente.post("/api/contatos", buildContact({ nome, tipo_pessoa: "fisica", cpf: "" })),
			201,
			contactWriteResponse,
		).dados;
		return {
			contato_id: contato.id,
			nome,
			tipo_pessoa: "fisica",
			tratamento: "feminino",
			cpf: cpf(),
			nacionalidade: "Brasileira",
			estado_civil: estadoCivil,
			profissao: "Professora",
			endereco: "Rua Exemplo, 10",
			conjuge: null,
		};
	};
	const { id } = checked(
		await gerente.post("/api/contratos", {
			dados: {
				modalidade: "locacao",
				titulo: "Locação da casa no Bessa",
				imovel_id: imovel.id,
				garantia: "caucao",
				uso: "Residencial",
				locadores: [await pessoa("Marina Nóbrega", "casado")],
				locatarios: [await pessoa("Luísa Prado", "solteiro")],
				fiadores: [],
				testemunhas: [],
				endereco_imovel: "Rua das Acácias, 40, João Pessoa/PB",
				inicio: "2040-01-10",
				fim: "2041-01-10",
				vencimento: "2040-02-10",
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
	for (const nome of ["contrato-rascunho.pdf", "contrato-assinado.pdf"])
		expect(
			(
				await gerente.upload(
					`/api/contratos/${id}/documentos?categoria=contrato`,
					buildDocumentPdf(),
					"application/pdf",
					nome,
				)
			).status,
		).toBe(201);
	await entrar(page, "gerente");
	await page.goto(`/contratos/${id}`);
	await centralizar(page.getByRole("combobox", { name: /^Estado civil/ }).first());
	await capturar(page, "1 estado civil");
	await page.getByRole("textbox", { name: /^Aluguel mensal/ }).fill("160000");
	await page.getByRole("button", { name: "Salvar contrato" }).click();
	await expect(page).toHaveURL(/\/contratos\?modalidade=locacao/);
	await page.waitForLoadState("networkidle");
	await capturar(page, "2 depois de salvar");
	await page.goto(`/contratos?modalidade=locacao&contrato=${id}`);
	const anteriores = page.getByText("Documentos anteriores");
	await anteriores.click();
	await centralizar(page.getByRole("heading", { name: "Documentos", exact: true }));
	await capturar(page, "3 documentos");
	await centralizar(anteriores);
	await capturar(page, "4 documentos anteriores");
	await page.goto("/contratos?modalidade=locacao");
	await expect(page.getByText("Nenhum contrato selecionado", { exact: true })).toBeVisible();
	await capturar(page, "5 lista do mes");
});
