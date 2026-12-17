import { ErroDominio } from "../comum/erros";

import type { Perfil } from "@crm/shared";

import type { Usuario } from "../comum/tipos";

/** Gestão: administrador e gerente. */
export const GESTAO = ["administrador", "gerente"] as const satisfies readonly Perfil[];

/** Equipe de vendas: a gestão e os corretores. */
export const EQUIPE = [...GESTAO, "corretor"] as const satisfies readonly Perfil[];

/** Operação recusada porque o perfil do usuário não está entre os permitidos. */
export class ErroPermissao extends ErroDominio {
	constructor() {
		super("Seu perfil não tem permissão para esta operação.", 403);
	}
}

/**
 * Exige que o usuário tenha um dos perfis permitidos pela operação. Vem antes de ler a entrada ou o
 * banco, para que a recusa seja a mesma qualquer que seja o pedido.
 *
 * @param usuario - Usuário autenticado.
 * @param perfis - Perfis que podem executar a operação.
 *
 * @throws {ErroPermissao} Quando o perfil do usuário não está na lista.
 */
export function exigirPerfil(usuario: Pick<Usuario, "perfil">, ...perfis: Perfil[]): void {
	if (!perfis.includes(usuario.perfil)) throw new ErroPermissao();
}
