import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked, cpf, presente } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

import type { Locator } from "@playwright/test";

import type { ContactInput } from "@crm/shared";
import type { Session } from "@crm/testing";

/**
 * Pessoa física cadastrada nos contatos.
 *
 * @param sessao - Sessão que a cadastra.
 * @param dados - O que o contrato precisa dela.
 *
 * @returns O contato.
 */
async function criarPessoa(sessao: Session, dados: Partial<ContactInput>) {
	return checked(
		await sessao.post(
			"/api/contatos",
			buildContact({ tipo_pessoa: "fisica", cpf: cpf(), ...dados }),
		),
		201,
		contactWriteResponse,
	).dados;
}

/**
 * Casa para alugar, com a proprietária já ligada a ela.
 *
 * @param sessao - Sessão que a cadastra.
 * @param titulo - Título do anúncio.
 * @param proprietaria - Id do contato dono da casa.
 *
 * @returns O imóvel.
 */
async function criarCasa(sessao: Session, titulo: string, proprietaria: string) {
	return checked(
		await sessao.post(
			"/api/imoveis",
			buildProperty({
				tipo_imovel: "casa",
				finalidade: "aluguel",
				titulo,
				valor_aluguel: 2500,
				proprietarios: [{ id: proprietaria, percentual: 100 }],
			}),
		),
		201,
		propertyCreatedResponse,
	).dados;
}

/**
 * Contrato antigo, gravado sem o CPF das pessoas: o formulário de hoje não deixa salvar assim.
 *
 * @param sessao - Sessão que o cadastra.
 * @param imovelId - Imóvel do contrato.
 *
 * @returns O contrato.
 */
async function contratoIncompleto(sessao: Session, imovelId: string) {
	const pessoa = (nome: string) => ({
		contato_id: null,
		nome,
		tipo_pessoa: "fisica",
		tratamento: "masculino",
		cpf: "",
		nacionalidade: "Brasileiro",
		estado_civil: "solteiro",
		profissao: "Comerciante",
		endereco: "Rua das Flores, 25, João Pessoa, PB",
		conjuge: null,
	});
	return checked(
		await sessao.post("/api/contratos", {
			dados: {
				modalidade: "locacao",
				titulo: "Contrato antigo sem CPF",
				imovel_id: imovelId,
				garantia: "caucao",
				uso: "Residencial",
				locadores: [pessoa("Antônio Pereira")],
				locatarios: [pessoa("Bruno Carvalho")],
				fiadores: [],
				testemunhas: [],
				endereco_imovel: "Rua das Flores, 25, João Pessoa, PB",
				inicio: "2026-10-10",
				fim: "2027-10-10",
				vencimento: "2026-11-10",
				dia_pagamento: 10,
				assinatura: "2026-10-10",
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

test("criar uma locação, gerar o documento, anexar o assinado e editar", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const proprietaria = await criarPessoa(gerente, {
		nome: "Marina Nóbrega",
		sexo: "feminino",
		estado_civil: "solteira",
		profissao: "Arquiteta",
		endereco: {
			logradouro: "Rua das Acácias",
			numero: "40",
			bairro: "Bessa",
			cidade: "João Pessoa",
			estado: "PB",
		},
	});
	// Falta a profissão, para mostrar como o CRM avisa.
	const inquilino = await criarPessoa(gerente, {
		nome: "Rafael Lins",
		sexo: "masculino",
		estado_civil: "solteiro",
	});
	const casa = await criarCasa(gerente, "Casa com quintal no Bessa", proprietaria.id);
	const codigo = presente(casa.codigo_referencia);

	await entrar(page, "gerente");
	await page.goto("/contratos?modalidade=locacao");
	await expect(page.getByText("Nenhum contrato neste período.")).toBeVisible();
	await capturar(page, "01 contratos de locacao");

	await page.getByRole("link", { name: "+ Novo contrato" }).click();
	await page.getByRole("combobox", { name: /^Garantia/ }).selectOption("caucao");
	await page.getByRole("button", { name: /^Imóvel: / }).click();
	await page.getByRole("combobox", { name: "Pesquisar Imóvel" }).fill(codigo);
	await page.getByRole("option", { name: new RegExp(codigo) }).click();
	await expect(page.getByRole("status").filter({ hasText: "preenchidos" })).toBeVisible();
	await capturar(page, "02 garantia e imovel");

	await centralizar(page.getByRole("textbox", { name: /^CPF/ }).first());
	await capturar(page, "03 proprietaria do imovel");

	await page.getByRole("button", { name: "+ Adicionar inquilino" }).click();
	await page.getByRole("button", { name: "Preencher a partir de um contato (Inquilino)" }).click();
	await page.getByRole("option", { name: inquilino.nome, exact: true }).click();
	const profissao = page.getByRole("textbox", { name: "Profissão" }).last();
	await expect(page.getByRole("textbox", { name: /^Nome$/ }).last()).toHaveValue(inquilino.nome);
	await centralizar(profissao);
	await capturar(page, "04 inquilino dos contatos");

	await page.getByRole("button", { name: "Hoje" }).click();
	await page.getByRole("textbox", { name: /^Condomínio/ }).fill("35000");
	const caucao = page.getByRole("textbox", { name: /^Valor da caução/ });
	await caucao.fill("750000");
	await centralizar(page.getByRole("textbox", { name: /^Aluguel mensal/ }));
	await capturar(page, "05 prazo e valores");

	const salvar = page.getByRole("button", { name: "Salvar contrato" });
	await salvar.click();
	const aviso = page.getByRole("alert").filter({ hasText: "Rafael Lins" });
	// A tela rola até o aviso: a captura espera a rolagem acabar.
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
	await expect(aviso).toBeInViewport();
	await capturar(page, "06 o que falta");

	await profissao.fill("Professor");
	await salvar.click();
	await expect(page).toHaveURL(/\/contratos\?modalidade=locacao/);
	// O primeiro pagamento é no mês que vem, então o contrato não entra na lista deste mês.
	const foraDoMes = page.getByRole("checkbox", { name: "Visualizar fora do mês" });
	await expect(page.getByText("Nenhum contrato neste período.")).toBeVisible();
	await capturar(page, "07 salvo mas fora do mes");

	await foraDoMes.check();
	await page.getByRole("button", { name: new RegExp(inquilino.nome) }).click();
	const documentos = page.getByRole("heading", { name: "Documentos" });
	await expect(page.getByRole("button", { name: /^Download Word de / })).toBeVisible();
	await centralizar(page.getByRole("button", { name: /^Download Word de / }));
	await capturar(page, "08 documentos gerados");

	await page.getByLabel("Adicionar documento (PDF ou Word)").setInputFiles({
		name: "contrato-assinado.pdf",
		mimeType: "application/pdf",
		buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
	});
	const enviado = page.getByRole("status").filter({ hasText: "Documento atualizado" });
	await expect(enviado).toBeVisible();
	await centralizar(documentos);
	await capturar(page, "09 assinado anexado");

	await page.getByRole("link", { name: /^Editar / }).click();
	const versoes = page.getByRole("heading", { name: "Histórico de versões" });
	await expect(versoes).toBeVisible();
	const editor = page.url();
	await centralizar(page.getByRole("link", { name: "Visualizar PDF" }));
	await capturar(page, "10 baixar word e pdf");

	await page.getByRole("textbox", { name: /^Aluguel mensal/ }).fill("270000");
	await salvar.click();
	await expect(page).toHaveURL(/\/contratos\?modalidade=locacao/);
	await page.goto(editor);
	await expect(page.getByText(/^Versão 2 ·/).last()).toBeVisible();
	await centralizar(versoes);
	await capturar(page, "11 versoes");

	const antiga = await criarCasa(gerente, "Casa na Rua das Flores", proprietaria.id);
	const { id } = await contratoIncompleto(gerente, antiga.id);
	await page.goto(`/contratos/${id}`);
	const pendencias = page.getByText("Pendências para gerar");
	await expect(pendencias).toBeVisible();
	await centralizar(pendencias);
	await capturar(page, "12 pendencias para gerar");
});
