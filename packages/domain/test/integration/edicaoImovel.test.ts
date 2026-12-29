// Edição de imóvel pelas operações do domínio, sobre um banco descartável: a edição direta e o
// pedido do corretor revisado pela gestão.
import { expect, test } from "vitest";

import { buildProperty } from "@crm/testing";

import { ErroDominio } from "../../src/comum/erros";
import * as imoveis from "../../src/imoveis/servico";
import * as solicitacoes from "../../src/solicitacoes/servico";
import { novoUsuario, usarBancoDescartavel } from "../apoio/banco";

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
 * Imóvel da gestão, visível aos corretores, e um pedido do corretor para trocar o título.
 *
 * @returns A gestão, o corretor, o imóvel e o id do pedido.
 */
async function imovelComPedidoDeTitulo() {
	const gerente = await novoUsuario("gerente");
	const corretor = await novoUsuario("corretor");
	const cadastro = buildProperty({ visivel_corretores: true });
	const { dados } = await imoveis.criarImovel(gerente, cadastro);
	const imovel = { id: dados.id, titulo: cadastro.titulo };
	const pedido = await imoveis.atualizarImovel(corretor, imovel.id, {
		titulo: "Título proposto pelo corretor",
	});
	if (!("solicitacao_id" in pedido)) throw new Error("A edição do corretor não virou pedido.");
	return { gerente, corretor, imovel, pedidoId: pedido.solicitacao_id };
}

/**
 * Situação de um pedido de edição, como o corretor que o fez a vê.
 *
 * @param corretor - Quem fez o pedido.
 * @param id - Id do pedido.
 *
 * @returns A situação, ou `undefined` se o pedido não aparece.
 */
async function statusDoPedido(
	corretor: Parameters<typeof solicitacoes.listarEdicoes>[0],
	id: string,
) {
	const lista = await solicitacoes.listarEdicoes(corretor, { status: "todos" });
	return lista.dados.find((pedido) => pedido.id === id)?.status;
}

test("pedido de edição do corretor só muda o imóvel quando a gestão aprova", async () => {
	const { gerente, corretor, imovel, pedidoId } = await imovelComPedidoDeTitulo();
	expect((await imoveis.fichaDoImovel(gerente, imovel.id)).titulo).toBe(imovel.titulo);

	expect(await solicitacoes.revisarEdicao(gerente, pedidoId, { decisao: "aprovar" })).toEqual({
		status: "aprovada",
	});

	expect((await imoveis.fichaDoImovel(gerente, imovel.id)).titulo).toBe(
		"Título proposto pelo corretor",
	);
	expect(await statusDoPedido(corretor, pedidoId)).toBe("aprovada");
});

test("aprovação é recusada se o campo mudou depois do pedido, e o pedido segue pendente", async () => {
	const { gerente, corretor, imovel, pedidoId } = await imovelComPedidoDeTitulo();
	await imoveis.atualizarImovel(gerente, imovel.id, { titulo: "Título da gestão" });

	await expect(
		solicitacoes.revisarEdicao(gerente, pedidoId, { decisao: "aprovar" }),
	).rejects.toSatisfy(erroCom(409));

	expect((await imoveis.fichaDoImovel(gerente, imovel.id)).titulo).toBe("Título da gestão");
	expect(await statusDoPedido(corretor, pedidoId)).toBe("pendente");
});

test("edição direta inválida é recusada com os erros e não grava nada", async () => {
	const gerente = await novoUsuario("gerente");
	const cadastro = buildProperty();
	const { dados: imovel } = await imoveis.criarImovel(gerente, cadastro);

	await expect(
		imoveis.atualizarImovel(gerente, imovel.id, { titulo: "Novo título", destaque: true }),
	).rejects.toSatisfy(
		(erro) =>
			erroCom(400)(erro) &&
			erro instanceof ErroDominio &&
			(erro.erros ?? []).some((mensagem) => mensagem.startsWith("Destaque indisponível")),
	);

	expect((await imoveis.fichaDoImovel(gerente, imovel.id)).titulo).toBe(cadastro.titulo);
});
