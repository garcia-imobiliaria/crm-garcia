import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

import type { Session } from "@crm/testing";

/** Tempo para a tela reagir antes da captura, também quando o comportamento muda. */
const ESPERA_MS = 600;

/**
 * Contrato de temporada já gravado, com imóvel e contatos de exemplo.
 *
 * @param sessao - Sessão da gestão.
 * @param titulo - Título do contrato.
 *
 * @returns O contrato e o código do imóvel.
 */
async function temporada(sessao: Session, titulo: string) {
	const imovel = checked(
		await sessao.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "aluguel" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const parte = async (nome: string) => {
		const contato = checked(
			await sessao.post("/api/contatos", { nome }),
			201,
			contactWriteResponse,
		).dados;
		return { contato_id: contato.id, nome: contato.nome, tipo_pessoa: "fisica" };
	};
	const dados = {
		externo: true,
		modalidade: "temporada",
		titulo,
		imovel_id: imovel.id,
		aluguel: "900.00",
		inicio: "2026-12-20",
		fim: "2027-01-05",
		locadores: [await parte("Helena Exemplo")],
		locatarios: [await parte("Rafael Exemplo")],
	};
	return { dados, codigo: imovel.codigo_referencia ?? "" };
}

test("contrato: arquivo que não vai, nova tentativa e imóvel já ocupado", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const { dados } = await temporada(gerente, "Temporada de verão");
	const { id } = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const outro = await temporada(gerente, "Temporada de férias");

	await entrar(page, "gerente");
	let quedas = 1;
	await page.route("**/api/contratos/*/documentos", async (rota) => {
		if (quedas === 0) return rota.continue();
		quedas -= 1;
		return rota.abort("connectionreset");
	});
	await page.goto(`/contratos/${id}`);
	await page.getByRole("textbox", { name: "Título" }).fill("Temporada de verão, revisada");
	await page.getByLabel("Selecionar contrato (PDF ou Word)").setInputFiles({
		name: "contrato-assinado.pdf",
		mimeType: "application/pdf",
		buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
	});
	const salvar = page.getByRole("button", { name: "Salvar contrato" });
	await salvar.click();
	await expect(page.getByRole("alert").first()).not.toBeEmpty();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "1 arquivo nao enviado");
	await salvar.click();
	await page.waitForTimeout(ESPERA_MS * 3);

	// O imóvel ganha um contrato enquanto o formulário de outro está aberto.
	await page.goto("/contratos/novo?modalidade=temporada");
	await page.getByRole("textbox", { name: "Título" }).fill("Outra temporada");
	await page.getByRole("button", { name: /^Imóvel: / }).click();
	await page.getByRole("combobox", { name: "Pesquisar Imóvel" }).fill(outro.codigo);
	await page.getByRole("option", { name: new RegExp(outro.codigo) }).click();
	for (const [rotulo, nome] of [
		["proprietários", "Helena Exemplo"],
		["inquilinos", "Rafael Exemplo"],
	] as const) {
		await page.getByRole("button", { name: `Adicionar ${rotulo}` }).click();
		await page.getByRole("combobox", { name: /Pesquisar/ }).fill(nome);
		await page.getByRole("option", { name: nome, exact: true }).first().click();
		await expect(page.getByRole("button", { name: `Remover ${nome}` })).toBeVisible();
	}
	await page.getByRole("textbox", { name: "Valor" }).fill("90000");
	await page.getByRole("textbox", { name: "Data de início" }).fill("20/12/2026");
	await page.getByRole("textbox", { name: "Data de fim" }).fill("05/01/2027");
	await page.getByLabel("Selecionar contrato (PDF ou Word)").setInputFiles({
		name: "contrato-assinado.pdf",
		mimeType: "application/pdf",
		buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
	});
	checked(
		await gerente.post("/api/contratos", { dados: outro.dados }),
		201,
		agreementWriteResponse,
	);
	await salvar.click();
	await expect(page.getByRole("alert").first()).toContainText("já possui um contrato");
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "2 imovel ja tem contrato");
});
