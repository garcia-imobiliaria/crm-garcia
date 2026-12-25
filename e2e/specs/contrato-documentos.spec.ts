import { readFile } from "node:fs/promises";

import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildDocumentPdf, buildProperty, checked, cpf, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

import type { Session } from "@crm/testing";

/** CPF com o último dígito errado. */
const CPF_ERRADO = "529.982.247-24";

const CPF_INVALIDO = "CPF inválido. Confira os números.";

/**
 * Locação gerada, com duas pessoas cadastradas. Só a completa pode ser salva pelo formulário: o
 * rascunho não tem CPF nem cláusula de garantia.
 *
 * @param sessao - Sessão que o cadastra.
 * @param mudancas - Campos do contrato que o teste precisa diferentes.
 * @param civis - Estado civil da dona e da inquilina.
 * @param completo - Com CPF e cláusula.
 *
 * @returns O contrato.
 */
async function rascunho(
	sessao: Session,
	mudancas: Record<string, unknown> = {},
	civis: [string, string] = ["solteiro", "solteiro"],
	completo = false,
) {
	const imovel = checked(
		await sessao.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "aluguel" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const pessoa = async (papel: string, estadoCivil: string) => {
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
			cpf: completo ? cpf() : "",
			cnpj: "",
			rg: "",
			orgao_expedidor: "",
			telefone: "",
			email: "",
			nacionalidade: "Brasileira",
			estado_civil: estadoCivil,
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
				locadores: [await pessoa("Dona", civis[0])],
				locatarios: [await pessoa("Inquilina", civis[1])],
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
				clausula_garantia: completo ? "Caução em dinheiro." : "",
				testemunhas: [],
				observacoes: "",
				...mudancas,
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

/** Datas de uma locação que ainda não paga nada neste mês. */
const NO_FUTURO = {
	inicio: "2040-01-10",
	fim: "2041-01-10",
	vencimento: "2040-02-10",
	assinatura: "2040-01-10",
};

/**
 * Cartão do contrato na lista lateral.
 *
 * @param page - Página dos contratos.
 * @param inquilina - Nome da inquilina.
 *
 * @returns O cartão.
 */
const cartao = (page: Page, inquilina: string) =>
	page
		.getByRole("complementary", { name: "Lista de contratos" })
		.getByRole("button", { name: new RegExp(inquilina) });

test("salvar volta à lista com o contrato aberto, mesmo fora do mês, e diz que salvou", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const contrato = await rascunho(gerente, NO_FUTURO, undefined, true);
	const inquilina = contrato.dados.locatarios[0]?.nome ?? "";
	await entrar(page, "gerente");
	await page.goto(`/contratos/${contrato.id}`);
	await page.getByRole("textbox", { name: /^Aluguel mensal/ }).fill("160000");
	await page.getByRole("button", { name: "Salvar contrato" }).click();

	await expect(page.getByText("Contrato salvo.", { exact: true })).toBeVisible();
	await expect(cartao(page, inquilina)).toHaveAttribute("aria-pressed", "true");
	await expect(page.getByRole("heading", { name: contrato.titulo })).toBeVisible();
});

test("a lista diz quantos contratos o mês esconde e os mostra", async ({ page, api }) => {
	const contrato = await rascunho(await api.como("gerente"), NO_FUTURO);
	const inquilina = contrato.dados.locatarios[0]?.nome ?? "";
	await entrar(page, "gerente");
	await page.goto("/contratos?modalidade=locacao");
	await expect(page.getByText(/^\d+ contratos? fora deste mês\.$/)).toBeVisible();
	await expect(cartao(page, inquilina)).toBeHidden();
	await page.getByRole("button", { name: "Mostrar todos" }).click();
	await expect(cartao(page, inquilina)).toBeVisible();
	await expect(page.getByRole("checkbox", { name: "Visualizar fora do mês" })).toBeChecked();
	await expect(page.getByText(/fora deste mês/)).toBeHidden();
});

test("o estado civil gravado aparece ao reabrir, e abrir não conta como alteração", async ({
	page,
	api,
}) => {
	const { id } = await rascunho(await api.como("gerente"), {}, ["casado", "Desquitada"]);
	await entrar(page, "gerente");
	await page.goto("/contratos?modalidade=locacao");
	await page.goto(`/contratos/${id}`);
	const campos = page.getByRole("combobox", { name: /^Estado civil/ });
	await expect(campos.first()).toHaveValue("casado");
	// Um valor antigo, fora da lista, aparece como foi escrito.
	await expect(campos.last().locator("option:checked")).toHaveText("Desquitada");
	const perguntas: string[] = [];
	page.on("dialog", (dialogo) => {
		perguntas.push(dialogo.message());
		void dialogo.accept();
	});
	await page.getByRole("link", { name: "Voltar aos contratos" }).click();
	await expect(page).toHaveURL(/\/contratos\?modalidade=locacao/);
	expect(perguntas).toEqual([]);
});

test("o arquivo de uma versão anterior continua à vista e abre dos documentos anteriores", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const { id } = await rascunho(gerente, {}, undefined, true);
	for (const nome of ["primeiro.pdf", "segundo.pdf"])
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
	await page.getByRole("textbox", { name: /^Aluguel mensal/ }).fill("170000");
	await page.getByRole("button", { name: "Salvar contrato" }).click();
	await expect(
		page.getByText("Contrato salvo. O arquivo anexado continua na versão 1."),
	).toBeVisible();

	// O cartão abre com o documento da versão atual e, abaixo, o arquivo da anterior.
	const contrato = page
		.getByRole("article")
		.filter({ has: page.getByRole("heading", { name: "Contrato", exact: true }) });
	await expect(contrato.getByRole("link", { name: /^Visualizar/ }).first()).toHaveAttribute(
		"href",
		`/contratos/${id}/visualizar`,
	);
	await expect(contrato.getByText("Arquivo anexado da versão 1")).toBeVisible();
	await expect(contrato.getByRole("link", { name: "Visualizar segundo.pdf" })).toHaveAttribute(
		"href",
		/\/visualizar\?documento=/,
	);

	await page.getByText("Documentos anteriores").click();
	const anteriores = page.getByRole("group").filter({ hasText: "Documentos anteriores" });
	await expect(anteriores.getByText("Contrato · versão 1")).toBeVisible();
	await expect(anteriores.getByRole("link", { name: "Visualizar primeiro.pdf" })).toBeVisible();
	const baixado = page.waitForEvent("download");
	await anteriores.getByRole("button", { name: "Download PDF de primeiro.pdf" }).click();
	expect((await baixado).suggestedFilename()).toBe("primeiro.pdf");
	await expect(anteriores.getByText("segundo.pdf")).toBeHidden();
});

for (const { origem, anexar } of [
	{ origem: "gerado", anexar: false },
	{ origem: "anexado", anexar: true },
])
	test(`o PDF do contrato ${origem} passa pela política de conteúdo e chega inteiro`, async ({
		page,
		context,
		api,
		politicaRespeitada,
	}) => {
		const gerente = await api.como("gerente");
		const { id } = await rascunho(gerente, {}, undefined, true);
		if (anexar)
			expect(
				(
					await gerente.upload(
						`/api/contratos/${id}/documentos?categoria=contrato`,
						buildDocumentPdf(),
						"application/pdf",
						"assinado.pdf",
					)
				).status,
			).toBe(201);
		await entrar(page, "gerente");
		await page.goto(`/contratos?modalidade=locacao&contrato=${id}`);
		const resposta = context.waitForEvent(
			"response",
			(recebida) => new URL(recebida.url()).pathname === `/contratos/${id}/visualizar`,
		);
		const aberta = context.waitForEvent("page");
		await page.getByRole("link", { name: /^Visualizar PDF de / }).click();
		expect((await resposta).headers()["content-security-policy"]).toContain("object-src 'none'");
		// Sem janela, o Chromium baixa o PDF em vez de mostrá-lo; com janela, abre no leitor dele.
		const pdf = await (await aberta).waitForEvent("download");
		expect(pdf.url()).toMatch(/^blob:/);
		expect((await readFile(await pdf.path())).subarray(0, 5).toString()).toBe("%PDF-");
		expect(politicaRespeitada).toEqual([]);
	});
