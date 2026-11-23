// Regra comum às duas formas de excluir um imóvel: a exclusão direta e o pedido aprovado.
import { ErroDominio } from "../comum/erros";

import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";

/**
 * Recusa a exclusão de um imóvel que tem contrato. As versões e os anexos do contrato apontam para
 * o imóvel e precisam continuar legíveis.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param id - Id do imóvel.
 *
 * @throws {ErroDominio} 409 quando o imóvel tem contrato.
 */
export async function garantirExcluivel(banco: Banco, id: string) {
	if (await repositorio.possuiContrato(banco, id))
		throw new ErroDominio("Este imóvel tem contrato registrado e não pode ser excluído.", 409);
}
