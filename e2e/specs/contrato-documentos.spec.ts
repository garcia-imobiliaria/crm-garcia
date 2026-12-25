import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Session } from "@crm/testing";

/** CPF com o último dígito errado. */
const CPF_ERRADO = "529.982.247-24";

const CPF_INVALIDO = "CPF inválido. Confira os números.";

/**
 * Rascunho de locação gerada, com duas pessoas cadastradas sem CPF.
 *
 * @param sessao - Sessão que o cadastra.
 *
 * @returns O contrato.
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
	const pessoa = async (papel: string) => {
		const contato = checked(
			await sessao.post(
				"/api/contatos",
				buildContact({
					nome: `${papel} ${faker.string.alpha(10)}`,
					tipo_pessoa: "fisica",
					cpf: "",
				}),
			),
			201,
			contactWriteResponse,
		).dados;
		return {
			contato_id: contato.id,
			nome: contato.nome,
			tipo_pessoa: "fisica",
			tratamento: "feminino",
			cpf: "",
			cnpj: "",
			rg: "",
			orgao_expedidor: "",
			telefone: "",
			email: "",
			nacionalidade: "Brasileira",
			estado_civil: "solteiro",
			profissao: "Professora",
			endereco: "Rua Exemplo, 10",
			representante: "",
			conjuge: null,
		};
	};
	return checked(
		await sessao.post("/api/contratos", {
			dados: {
				modalidade: "locacao",
				titulo: `Rascunho ${faker.string.alpha(10)}`,
				imovel_id: imovel.id,
				garantia: "caucao",
				uso: "Residencial",
				locadores: [await pessoa("Dona")],
				locatarios: [await pessoa("Inquilina")],
				fiadores: [],
				endereco_imovel: "Rua do Imóvel, 1, João Pessoa/PB",
				descricao_imovel: "",
				inicio: "2026-10-10",
				fim: "2027-10-10",
				vencimento: "2026-11-10",
				dia_pagamento: 10,
				assinatura: "2026-10-10",
				cidade_assinatura: "João Pessoa",
				aluguel: "1500.00",
				condominio: "",
				condominio_incluso: true,
				agua_inclusa: false,
				gas_incluso: false,
				pagamento: "pix",
				indice_reajuste: "IGP-M",
				garantia_valor: "4500.00",
				garantia_descricao: "",
				clausula_garantia: "",
				testemunhas: [],
				observacoes: "",
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
}

test("locação com CPF errado marca o campo da pessoa e o da testemunha, sem enviar", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const { id } = await rascunho(gerente);
	await entrar(page, "gerente");
	let envios = 0;
	page.on("request", (pedido) => {
		if (pedido.method() === "PUT" && pedido.url().includes("/api/contratos/")) envios += 1;
	});
	await page.goto(`/contratos/${id}`);
	const cpfDona = page.getByRole("textbox", { name: /^CPF/ }).first();
	await cpfDona.fill(CPF_ERRADO);
	await page.getByRole("button", { name: "+ Testemunha" }).click();
	const cpfTestemunha = page.getByRole("textbox", { name: /^CPF da testemunha 1/ });
	await cpfTestemunha.fill("123");
	await page.getByRole("button", { name: "Salvar contrato" }).click();

	await expect(cpfDona).toHaveAttribute("aria-invalid", "true");
	await expect(cpfTestemunha).toHaveAttribute("aria-invalid", "true");
	await expect(page.getByRole("alert").filter({ hasText: CPF_INVALIDO })).toBeVisible();
	expect(envios).toBe(0);
});

test("venda com CPF errado marca o campo da pessoa e não envia", async ({ page }) => {
	await entrar(page, "gerente");
	let envios = 0;
	page.on("request", (pedido) => {
		if (pedido.method() === "POST" && pedido.url().endsWith("/api/contratos")) envios += 1;
	});
	await page.goto("/contratos/novo?modalidade=venda");
	await page.getByRole("button", { name: "+ Adicionar vendedor" }).click();
	const campo = page.getByRole("textbox", { name: /^CPF/ }).first();
	await campo.fill(CPF_ERRADO);
	await page.getByRole("button", { name: "Salvar contrato" }).click();
	await expect(campo).toHaveAttribute("aria-invalid", "true");
	await expect(page.getByRole("alert").filter({ hasText: CPF_INVALIDO })).toBeVisible();
	expect(envios).toBe(0);
});
