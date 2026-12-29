// Exclusão de um imóvel. A exclusão direta pela gestão e a aprovação de um pedido de exclusão
// passam por aqui, na transação de quem chama.
import { ErroDominio } from "../comum/erros";
import * as solicitacoesRepositorio from "../solicitacoes/repositorio";

import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";

/**
 * Exclui o imóvel na transação em curso: trava o imóvel, recusa o que tem contrato (as versões e
 * os anexos do contrato apontam para ele e precisam continuar legíveis), aprova os pedidos de
 * exclusão pendentes e recusa os de edição em nome de quem exclui, e apaga o imóvel; fotos, características e vínculos
 * saem em cascata.
 *
 * @param banco - Transação em curso.
 * @param id - Id do imóvel.
 * @param revisorId - Quem exclui, registrado como revisor dos pedidos pendentes.
 *
 * @returns Os objetos armazenados que o imóvel referenciava, para soltar depois do commit.
 *
 * @throws {ErroDominio} 404 quando o imóvel não existe; 409 quando tem contrato.
 */
export async function excluirNaTransacao(banco: Banco, id: string, revisorId: string) {
	if (!(await repositorio.buscarImovel(banco, id, true)))
		throw new ErroDominio("Imóvel não encontrado.", 404);
	if (await repositorio.possuiContrato(banco, id))
		throw new ErroDominio("Este imóvel tem contrato registrado e não pode ser excluído.", 409);
	await solicitacoesRepositorio.aprovarExclusoesPendentes(banco, id, revisorId);
	await solicitacoesRepositorio.recusarEdicoesPendentes(banco, id, revisorId);
	return repositorio.excluirImovel(banco, id);
}
