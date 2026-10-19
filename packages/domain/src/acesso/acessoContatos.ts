import { and, eq, not, or, sql } from "drizzle-orm";

import { schema } from "@crm/database";

import { gestao } from "./acessoImoveis";

import type { SQL } from "drizzle-orm";

import type { Usuario } from "../comum/tipos";

const { contatos } = schema;

/**
 * Condição do Drizzle para os contatos que o usuário pode ver, com a mesma regra de `filtro`.
 *
 * @param usuario - Usuário autenticado.
 *
 * @returns A condição sobre a tabela `contatos`, ou `undefined` para a gestão (vê todos).
 */
function contatoVisivel(usuario: Usuario): SQL | undefined {
	if (gestao(usuario)) return undefined;
	return or(
		eq(contatos.criado_por, usuario.id),
		and(
			not(sql`(${usuario.id} = ANY(${contatos.bloqueados}))`),
			or(not(contatos.privado), sql`${usuario.id} = ANY(${contatos.acesso_usuarios})`),
		),
	);
}

/**
 * Predicado SQL dos contatos que o usuário pode ver. A gestão vê todos; o corretor vê os que
 * criou e, dos demais, os compartilhados em que não foi bloqueado e os privados que lhe foram
 * liberados (`acesso_usuarios`).
 *
 * @param usuario - Usuário autenticado.
 * @param alias - Apelido da tabela `contatos` na consulta.
 * @param parametro - Marcador do parâmetro com o id do usuário.
 *
 * @returns Condição SQL; `TRUE` para a gestão.
 */
function filtro(usuario: Usuario, alias = "c", parametro = "$1"): string {
	return gestao(usuario) ? "TRUE" : (
			`(${alias}.criado_por=${parametro} OR (NOT (${parametro}=ANY(${alias}.bloqueados)) AND (NOT ${alias}.privado OR ${parametro}=ANY(${alias}.acesso_usuarios))))`
		);
}

/**
 * Parâmetros que acompanham `filtro`: o id do usuário, exceto para a gestão.
 *
 * @param usuario - Usuário autenticado.
 *
 * @returns Lista vazia para a gestão, ou só o id do usuário.
 */
function parametrosFiltro(usuario: Usuario): string[] {
	return gestao(usuario) ? [] : [usuario.id];
}

/**
 * Se o usuário gerencia privacidade, acessos e dados bancários do contato: gestão ou criador.
 *
 * @param usuario - Usuário autenticado.
 * @param criadoPor - Criador do contato.
 *
 * @returns Verdadeiro para a gestão e para o criador.
 */
function gerenciaAcesso(usuario: Usuario, criadoPor: unknown): boolean {
	return gestao(usuario) || criadoPor === usuario.id;
}
export { contatoVisivel, filtro, parametrosFiltro, gerenciaAcesso };
