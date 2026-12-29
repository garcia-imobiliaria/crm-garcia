import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

import type { Session } from "@crm/testing";

/** Pausa para o passo ser lido na gravação. */
const ESPERA_MS = 900;

/**
 * Cadastra um imóvel que os corretores veem.
 *
 * @param sessao - Quem cadastra.
 * @param titulo - Título do imóvel.
 *
 * @returns O id do imóvel.
 */
async function novoImovel(sessao: Session, titulo: string): Promise<string> {
	const resposta = await sessao.post(
		"/api/imoveis",
		buildProperty({
			titulo,
			tipo_imovel: "casa",
			finalidade: "venda",
			valor_venda: 580_000,
			visivel_corretores: true,
		}),
	);
	return checked(resposta, 201, propertyCreatedResponse).dados.id;
}

/**
 * Cadastra uma pessoa para o contrato.
 *
 * @param sessao - Quem cadastra.
 * @param nome - Nome da pessoa.
 *
 * @returns O participante do contrato.
 */
async function participante(sessao: Session, nome: string) {
	const contato = checked(
		await sessao.post("/api/contatos", buildContact({ tipo_pessoa: "fisica", nome })),
		201,
		contactWriteResponse,
	).dados;
	return { contato_id: contato.id, nome: contato.nome };
}

test("o imóvel mostra o que já espera a gestão, e o contrato impede a exclusão", async ({
	page,
	api,
}) => {
	const corretor = await api.como("corretor");
	const daGestao = await novoImovel(await api.como("gerente"), "Casa de esquina em Tambaú");
	const pedido = await corretor.put(`/api/imoveis/${daGestao}`, { valor_venda: 550_000 });
	expect(pedido.status).toBe(202);
	const comContrato = await novoImovel(corretor, "Casa vendida em Manaíra");
	checked(
		await corretor.post("/api/contratos", {
			dados: {
				modalidade: "venda",
				externo: true,
				titulo: "Venda da casa em Manaíra",
				imovel_id: comContrato,
				locadores: [await participante(corretor, "Pessoa Vendedora Exemplo")],
				locatarios: [await participante(corretor, "Pessoa Compradora Exemplo")],
				inicio: "2026-12-01",
				fim: "2027-12-01",
				aluguel: "580000.00",
			},
		}),
		201,
		agreementWriteResponse,
	);

	await entrar(page, "corretor");
	await page.goto(`/imovel/${daGestao}/editar`);
	await expect(page.getByRole("link", { name: "Ver a solicitação" })).toBeVisible();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "1 alteracao ja solicitada");

	await page.goto(`/imovel/${daGestao}`);
	await page.getByRole("button", { name: "Solicitar exclusão" }).click();
	const espera = page.getByText(/solicitação de exclusão aguardando a gestão/);
	await expect(espera).toBeVisible();
	await espera.scrollIntoViewIfNeeded();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "2 exclusao ja solicitada");

	await page.goto(`/imovel/${comContrato}`);
	await page.getByRole("button", { name: "Solicitar exclusão" }).click();
	const recusa = page.getByRole("alert").filter({ hasText: "não pode ser excluído" });
	await expect(recusa).toBeVisible();
	await recusa.scrollIntoViewIfNeeded();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "3 imovel com contrato");
});
