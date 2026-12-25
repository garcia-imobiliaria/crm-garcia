import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked } from "@crm/testing";

import { capturar, entrar, test } from "./apoio";

import type { Session } from "@crm/testing";

/** Tempo para a tela reagir antes da captura, também quando o comportamento muda. */
const ESPERA_MS = 800;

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
					nome: `${papel} Exemplo`,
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
				titulo: "Locação de exemplo",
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

test("contrato com CPF errado: aviso em cada campo", async ({ page, api }) => {
	const { id } = await rascunho(await api.como("gerente"));
	await entrar(page, "gerente");
	await page.goto(`/contratos/${id}`);
	const cpfDona = page.getByRole("textbox", { name: /^CPF/ }).first();
	await cpfDona.fill("529.982.247-24");
	await page.getByRole("button", { name: "+ Testemunha" }).click();
	const testemunha = page.getByRole("textbox", { name: /^Nome da testemunha 1/ });
	await testemunha.fill("Paulo Exemplo");
	await page.getByRole("textbox", { name: /^CPF da testemunha 1/ }).fill("111.111.111-11");
	await page.getByRole("button", { name: "Salvar contrato" }).click();
	await page.waitForTimeout(ESPERA_MS * 2);
	await capturar(page, "1 aviso ao salvar");
	// Antes da mudança, salvar levava à lista: ali não há campo a mostrar.
	if (await cpfDona.isVisible()) {
		await cpfDona.scrollIntoViewIfNeeded();
		await page.waitForTimeout(ESPERA_MS);
		await capturar(page, "2 campo marcado");
	}
});
