// Exclusão de imóvel pelas operações do domínio, sobre um banco descartável: a exclusão direta e o
// pedido do corretor revisado pela gestão.
import { expect, test } from "vitest";

import { buildProperty } from "@crm/testing";

import { ErroDominio } from "../../src/comum/erros";
import * as imoveis from "../../src/imoveis/servico";
import * as solicitacoes from "../../src/solicitacoes/servico";
import { novoUsuario, usarBancoDescartavel } from "../apoio/banco";
import { novoContrato } from "../apoio/contratoGravado";

usarBancoDescartavel();

/**
 * Teste de erro do domínio com o status esperado.
 *
 * @param status - Status HTTP do erro.
 *
 * @returns O predicado para `rejects.toSatisfy`.
 */
const erroCom = (status: number) => (erro: unknown) =>
	erro instanceof ErroDominio && erro.status === status;

/**
 * Imóvel visível aos corretores, cadastrado pela gestão, com um pedido de exclusão pendente.
 *
 * @returns A gestão, o corretor, o imóvel e o pedido.
 */
async function imovelComPedido() {
	const gerente = await novoUsuario("gerente");
	const corretor = await novoUsuario("corretor");
	const { dados: imovel } = await imoveis.criarImovel(gerente, {
		...buildProperty(),
		visivel_corretores: true,
	});
	const pedido = await solicitacoes.solicitarExclusao(corretor, imovel.id, {
		motivo: "Vendido por outra imobiliária.",
	});
	return { gerente, corretor, imovel, pedido };
}

/**
 * Situação de um pedido de exclusão, como o corretor que o fez a vê.
 *
 * @param corretor - Quem fez o pedido.
 * @param id - Id do pedido.
 *
 * @returns A situação, ou `undefined` se o pedido não aparece.
 */
async function statusDoPedido(
	corretor: Parameters<typeof solicitacoes.listarExclusoes>[0],
	id: string,
) {
	const lista = await solicitacoes.listarExclusoes(corretor, { status: "todos" });
	return lista.dados.find((pedido) => pedido.id === id)?.status;
}

test("excluir o imóvel direto aprova o pedido pendente, que não pode mais ser revisado", async () => {
	const { gerente, corretor, imovel, pedido } = await imovelComPedido();

	await imoveis.removerImovel(gerente, imovel.id);

	expect(await statusDoPedido(corretor, pedido.id)).toBe("aprovada");
	await expect(
		solicitacoes.revisarExclusao(gerente, pedido.id, {
			decisao: "negar",
			motivo: "O imóvel continua disponível.",
		}),
	).rejects.toSatisfy(erroCom(409));
	await expect(imoveis.fichaDoImovel(gerente, imovel.id)).rejects.toSatisfy(erroCom(404));
});

test("pedido negado mantém o imóvel, e um novo pedido aprovado o exclui", async () => {
	const { gerente, corretor, imovel, pedido } = await imovelComPedido();

	expect(
		await solicitacoes.revisarExclusao(gerente, pedido.id, {
			decisao: "negar",
			motivo: "O imóvel continua disponível.",
		}),
	).toEqual({
		status: "negada",
	});
	expect((await imoveis.fichaDoImovel(gerente, imovel.id)).id).toBe(imovel.id);

	const novo = await solicitacoes.solicitarExclusao(corretor, imovel.id, {});
	expect(await solicitacoes.revisarExclusao(gerente, novo.id, { decisao: "aprovar" })).toEqual({
		status: "aprovada",
	});
	await expect(imoveis.fichaDoImovel(gerente, imovel.id)).rejects.toSatisfy(erroCom(404));
	expect(await statusDoPedido(corretor, pedido.id)).toBe("negada");
});

test("dois pedidos ao mesmo tempo para o mesmo imóvel: um é registrado, o outro recusado", async () => {
	const { gerente, corretor, imovel, pedido } = await imovelComPedido();
	await solicitacoes.revisarExclusao(gerente, pedido.id, {
		decisao: "negar",
		motivo: "O imóvel continua disponível.",
	});

	const resultados = await Promise.allSettled([
		solicitacoes.solicitarExclusao(corretor, imovel.id, {}),
		solicitacoes.solicitarExclusao(corretor, imovel.id, {}),
	]);

	expect(resultados.filter((resultado) => resultado.status === "fulfilled")).toHaveLength(1);
	const recusa = resultados.find((resultado) => resultado.status === "rejected");
	expect(erroCom(409)(recusa?.reason)).toBe(true);
});

test("imóvel com contrato não é excluído direto nem por pedido aprovado, e o pedido segue pendente", async () => {
	const { gerente, corretor, imovel, pedido } = await imovelComPedido();
	await novoContrato(gerente, imovel.id);

	await expect(imoveis.removerImovel(gerente, imovel.id)).rejects.toSatisfy(erroCom(409));
	await expect(
		solicitacoes.revisarExclusao(gerente, pedido.id, { decisao: "aprovar" }),
	).rejects.toSatisfy(erroCom(409));

	expect(await statusDoPedido(corretor, pedido.id)).toBe("pendente");
	expect((await imoveis.fichaDoImovel(gerente, imovel.id)).id).toBe(imovel.id);
});
