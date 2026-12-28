import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked, cpf, faker } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";

import type { Locator, Page } from "@playwright/test";

import type { Session } from "@crm/testing";

/** Configuração dos contratos na API, que o formulário espera para abrir. */
const API_CONFIGURACAO = "/api/contratos/configuracao";

const PDF = {
	name: "contrato-assinado.pdf",
	mimeType: "application/pdf",
	buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
};

/**
 * Imóvel para alugar com um proprietário nos contatos.
 *
 * @param sessao - Quem cadastra.
 *
 * @returns O imóvel e o contato do proprietário.
 */
async function cadastros(sessao: Session) {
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
			buildContact({ nome: `Dona ${faker.string.alpha(8)}`, tipo_pessoa: "fisica", cpf: cpf() }),
		),
		201,
		contactWriteResponse,
	).dados;
	return { imovel, dona };
}

/**
 * Locação gerada, a começar em 2040, sem a profissão e o CPF da inquilina.
 *
 * @param sessao - Quem grava.
 *
 * @returns O contrato gravado e o nome da inquilina.
 */
async function rascunho(sessao: Session) {
	const { imovel, dona } = await cadastros(sessao);
	const inquilina = `Inquilina ${faker.string.alpha(8)}`;
	const pessoa = {
		tipo_pessoa: "fisica",
		tratamento: "feminino",
		nacionalidade: "Brasileira",
		estado_civil: "solteira",
		profissao: "Professora",
		endereco: "Rua Exemplo, 10",
		conjuge: null,
	};
	const contrato = checked(
		await sessao.post("/api/contratos", {
			dados: {
				modalidade: "locacao",
				titulo: `Preparo ${faker.string.alpha(8)}`,
				imovel_id: imovel.id,
				garantia: "caucao",
				uso: "Residencial",
				locadores: [{ ...pessoa, contato_id: dona.id, nome: dona.nome, cpf: cpf() }],
				locatarios: [{ ...pessoa, contato_id: null, nome: inquilina, cpf: "", profissao: "" }],
				fiadores: [],
				testemunhas: [],
				endereco_imovel: "Rua do Imóvel, 1, João Pessoa/PB",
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
	return { contrato, inquilina };
}

/**
 * Aviso de carregamento do formulário.
 *
 * @param page - Página do teste.
 *
 * @returns O texto que os leitores de tela recebem.
 */
const aviso = (page: Page): Locator =>
	page.getByRole("status").filter({ hasText: "Carregando contrato…" });

test("abrir um contrato novo ou gravado mostra o contorno do formulário enquanto carrega", async ({
	page,
	api,
	segurarNaApi,
}) => {
	const { contrato } = await rascunho(await api.como("gerente"));
	await entrar(page, "gerente");
	await page.goto(`/contratos?modalidade=locacao&contrato=${contrato.id}`);
	const editar = page.getByRole("link", { name: /^Editar Preparo/ });
	await expect(editar).toBeVisible();

	let configuracao = await segurarNaApi(API_CONFIGURACAO);
	await page.getByRole("link", { name: "+ Novo contrato" }).click();
	await configuracao.chegou();
	await expect(aviso(page)).toHaveCount(1);
	await expect(page.getByRole("heading", { name: "Contratos · Locação" })).toHaveCount(0);
	await configuracao.liberar();
	await expect(page.getByRole("heading", { level: 1, name: "Novo contrato" })).toBeVisible();
	await expect(aviso(page)).toHaveCount(0);

	await page.goto(`/contratos?modalidade=locacao&contrato=${contrato.id}`);
	configuracao = await segurarNaApi(API_CONFIGURACAO);
	await editar.click();
	await configuracao.chegou();
	await expect(aviso(page)).toHaveCount(1);
	await configuracao.liberar();
	await expect(page.getByRole("heading", { level: 1, name: "Contrato de locação" })).toBeVisible();
	await expect(aviso(page)).toHaveCount(0);
});

test("ao escolher o imóvel, o botão diz que os dados dele estão carregando", async ({
	page,
	api,
	segurarNaApi,
}) => {
	const { imovel } = await cadastros(await api.como("gerente"));
	await entrar(page, "gerente");
	await page.goto("/contratos/novo?modalidade=locacao");
	const dados = await segurarNaApi(`/api/imoveis/${imovel.id}`);
	await escolherImovel(page, imovel.codigo_referencia ?? "");
	await dados.chegou();
	await expect(page.getByRole("button", { name: "Carregando o imóvel…" })).toBeDisabled();
	await dados.liberar();
	await expect(page.getByRole("button", { name: "Salvar contrato" })).toBeEnabled();
});

/**
 * Escolhe um imóvel no formulário.
 *
 * @param page - Formulário aberto.
 * @param codigo - Código de referência do imóvel.
 */
async function escolherImovel(page: Page, codigo: string): Promise<void> {
	await page.getByRole("button", { name: /^Imóvel: / }).click();
	await page.getByRole("combobox", { name: "Pesquisar Imóvel" }).fill(codigo);
	await page.getByRole("option", { name: new RegExp(codigo) }).click();
}

test("o corretor vê o que falta no contrato, com o nome dos campos, e quem faz o download", async ({
	page,
	api,
}) => {
	const { contrato, inquilina } = await rascunho(await api.como("corretor"));
	await entrar(page, "corretor");
	await page.goto(`/contratos/${contrato.id}`);
	const documentos = page.getByRole("complementary", { name: "Documentos do contrato" });
	await expect(documentos.getByText("Pendências para gerar")).toBeVisible();
	await expect(documentos.getByText(`Complete CPF e profissão de ${inquilina}.`)).toBeVisible();
	await expect(documentos.getByText("O download é feito pela gestão.")).toBeVisible();
	await expect(documentos.getByRole("link", { name: "Baixar Word" })).toHaveCount(0);
	await expect(documentos.getByRole("heading", { name: "Contrato assinado" })).toBeVisible();
	await expect(documentos.getByRole("heading", { name: "Contrato externo" })).toHaveCount(0);
	await expectAccessible(page);

	await page.getByRole("button", { name: "Salvar contrato" }).click();
	await expect(
		page.getByRole("alert").filter({ hasText: `Complete profissão de ${inquilina}.` }),
	).toBeVisible();
});

test("o painel não mostra um pagamento anterior ao primeiro vencimento", async ({ page, api }) => {
	const { contrato } = await rascunho(await api.como("gerente"));
	await entrar(page, "gerente");
	await page.goto(`/contratos?modalidade=locacao&contrato=${contrato.id}`);
	const pagamento = page
		.locator(".crm-agreement-detail div")
		.filter({ has: page.getByText("Dia de pagamento", { exact: true }) })
		.last();
	await expect(pagamento).toContainText("10/02/2040");
});

test("locação externa com garantia aceita uma inquilina digitada e a cadastra", async ({
	page,
	api,
}) => {
	const { imovel, dona } = await cadastros(await api.como("gerente"));
	const inquilina = `Inquilina ${faker.string.alpha(8)}`;
	await entrar(page, "gerente");
	await page.goto("/contratos/novo?modalidade=locacao&externo=1");
	await page.getByRole("combobox", { name: /^Garantia/ }).selectOption("seguro");
	await escolherImovel(page, imovel.codigo_referencia ?? "");
	await expect(page.getByRole("textbox", { name: /^Endereço completo do imóvel/ })).not.toHaveValue(
		"",
	);
	await page.getByRole("button", { name: "+ Adicionar proprietário" }).click();
	await page
		.getByRole("button", { name: /Preencher a partir de um contato \(Proprietário\)/ })
		.click();
	await page.getByRole("combobox", { name: /Pesquisar/ }).fill(dona.nome);
	await page.getByRole("option", { name: dona.nome, exact: true }).click();
	const nomes = page.getByRole("textbox", { name: "Nome", exact: true });
	await expect(nomes.first()).toHaveValue(dona.nome);
	await page.getByRole("button", { name: "+ Adicionar inquilino" }).click();
	await nomes.last().fill(inquilina);
	await page.getByRole("textbox", { name: /^Início/ }).fill("10/10/2026");
	await page.getByRole("textbox", { name: /^Aluguel mensal/ }).fill("150000");
	await page.getByLabel("Condomínio incluso").check();
	await page.getByRole("combobox", { name: /^Forma de pagamento/ }).selectOption("pix");
	await page.getByLabel("Selecionar contrato (PDF ou Word)").setInputFiles(PDF);
	await page.getByRole("button", { name: "Salvar contrato" }).click();

	await expect(page.getByText("Contrato salvo")).toBeVisible();
	await expect(page.locator(".crm-agreement-detail")).toContainText(inquilina);
	await page.goto(`/contatos?busca=${encodeURIComponent(inquilina)}`);
	await expect(page.getByText(inquilina).first()).toBeVisible();
});
