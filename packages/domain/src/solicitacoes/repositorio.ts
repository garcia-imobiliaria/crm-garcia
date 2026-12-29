// Consultas dos pedidos de edição e de exclusão de imóveis (`solicitacoes_edicao` e
// `solicitacoes_exclusao`). Só este arquivo conhece as tabelas; o serviço decide o resto.
import { and, count, desc, eq, getTableColumns, inArray, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { schema } from "@crm/database";

import type { SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import type { Banco } from "@crm/database";

import type { DadosImovel } from "../comum/tipos";

const { imoveis, solicitacoes_edicao, solicitacoes_exclusao, usuarios } = schema;

/** Motivo gravado nos pedidos de edição que o imóvel excluído deixa sem efeito. */
const MOTIVO_IMOVEL_EXCLUIDO = "O imóvel foi excluído.";

/** Pedidos por página nas listas. */
export const POR_PAGINA = 20;

/** Situação de um pedido. */
export type StatusPedido = "pendente" | "aprovada" | "negada";

/** Decisão sobre um pedido, como fica gravada. */
export interface Decisao {
	/** Situação final. */
	status: Exclude<StatusPedido, "pendente">;

	/** Motivo da recusa, que quem pediu lê. */
	motivo?: string;
}

/** Recorte de uma lista de pedidos. */
export interface FiltroPedidos {
	/** Só os pedidos nesta situação; todos quando ausente. */
	status?: StatusPedido;

	/** Só os pedidos deste usuário (corretor). */
	solicitadoPor?: string;

	/** Página, a partir de 1. */
	pagina: number;
}

/** Revisor de cada pedido, na lista. */
const revisores = alias(usuarios, "revisor");

/**
 * Condição de uma lista de pedidos.
 *
 * @param colunas - Colunas `status` e `solicitado_por` da tabela.
 * @param colunas.status - Situação do pedido.
 * @param colunas.solicitado_por - Autor do pedido.
 * @param filtro - Recorte pedido.
 *
 * @returns A condição, ou `undefined` sem recorte.
 */
function condicaoDe(
	colunas: { status: AnyPgColumn; solicitado_por: AnyPgColumn },
	filtro: FiltroPedidos,
): SQL | undefined {
	return and(
		filtro.solicitadoPor ? eq(colunas.solicitado_por, filtro.solicitadoPor) : undefined,
		filtro.status ? eq(colunas.status, filtro.status) : undefined,
	);
}

/**
 * Se o usuário já tem um pedido de edição pendente para o imóvel.
 *
 * @param banco - Conexão ou transação.
 * @param imovelId - Id do imóvel.
 * @param usuarioId - Id do autor.
 *
 * @returns `true` quando há um pedido pendente.
 */
export async function edicaoPendente(banco: Banco, imovelId: string, usuarioId: string) {
	const [pedido] = await banco
		.select({ id: solicitacoes_edicao.id })
		.from(solicitacoes_edicao)
		.where(
			and(
				eq(solicitacoes_edicao.imovel_id, imovelId),
				eq(solicitacoes_edicao.solicitado_por, usuarioId),
				eq(solicitacoes_edicao.status, "pendente"),
			),
		);
	return pedido !== undefined;
}

/**
 * Registra um pedido de edição.
 *
 * @param banco - Transação em curso.
 * @param pedido - Imóvel, título, autor, alterações propostas e valores atuais dos campos.
 *
 * @returns O id do pedido.
 */
export async function inserirEdicao(
	banco: Banco,
	pedido: typeof solicitacoes_edicao.$inferInsert,
): Promise<string> {
	const [criado] = await banco
		.insert(solicitacoes_edicao)
		.values(pedido)
		.returning({ id: solicitacoes_edicao.id });
	if (!criado) throw new Error("Pedido de edição não registrado.");
	return criado.id;
}

/**
 * Pedidos de edição de uma página, os mais recentes primeiro, com os nomes do autor e do revisor.
 *
 * @param banco - Conexão.
 * @param filtro - Recorte e página.
 *
 * @returns O total do recorte e os pedidos da página.
 */
export async function listarEdicoes(banco: Banco, filtro: FiltroPedidos) {
	const condicao = condicaoDe(solicitacoes_edicao, filtro);
	const [contagem] = await banco
		.select({ total: count() })
		.from(solicitacoes_edicao)
		.where(condicao);
	const dados = await banco
		.select({
			...getTableColumns(solicitacoes_edicao),
			solicitante: usuarios.nome,
			revisor: revisores.nome,
		})
		.from(solicitacoes_edicao)
		.innerJoin(usuarios, eq(usuarios.id, solicitacoes_edicao.solicitado_por))
		.leftJoin(revisores, eq(revisores.id, solicitacoes_edicao.revisado_por))
		.where(condicao)
		.orderBy(desc(solicitacoes_edicao.criado_em), desc(solicitacoes_edicao.id))
		.limit(POR_PAGINA)
		.offset((filtro.pagina - 1) * POR_PAGINA);
	return { total: contagem?.total ?? 0, dados };
}

/**
 * Imóvel de um pedido de edição, sem travar nada (para travar o imóvel antes do pedido).
 *
 * @param banco - Transação em curso.
 * @param id - Id do pedido.
 *
 * @returns O id do imóvel (nulo se ele foi excluído), ou `undefined` sem pedido.
 */
export async function imovelDaEdicao(banco: Banco, id: string) {
	const [pedido] = await banco
		.select({ imovel_id: solicitacoes_edicao.imovel_id })
		.from(solicitacoes_edicao)
		.where(eq(solicitacoes_edicao.id, id));
	return pedido;
}

/**
 * Trava um pedido de edição até o fim da transação.
 *
 * @param banco - Transação em curso.
 * @param id - Id do pedido.
 *
 * @returns Situação, valores de base e alterações, ou `undefined`.
 */
export async function travarEdicao(banco: Banco, id: string) {
	const [pedido] = await banco
		.select({
			status: solicitacoes_edicao.status,
			base: sql<Record<string, unknown>>`${solicitacoes_edicao.base}`,
			alteracoes: sql<DadosImovel>`${solicitacoes_edicao.alteracoes}`,
		})
		.from(solicitacoes_edicao)
		.where(eq(solicitacoes_edicao.id, id))
		.for("update");
	return pedido;
}

/**
 * Grava a decisão sobre um pedido de edição.
 *
 * @param banco - Transação em curso.
 * @param id - Id do pedido.
 * @param decisao - Situação final e, na recusa, o motivo.
 * @param revisorId - Quem decidiu.
 */
export async function resolverEdicao(
	banco: Banco,
	id: string,
	decisao: Decisao,
	revisorId: string,
) {
	await banco
		.update(solicitacoes_edicao)
		.set({
			status: decisao.status,
			motivo_recusa: decisao.motivo ?? null,
			revisado_por: revisorId,
			revisado_em: sql`now()`,
		})
		.where(eq(solicitacoes_edicao.id, id));
}

/**
 * Trava o imóvel e devolve o que o pedido de exclusão precisa dele.
 *
 * @param banco - Transação em curso.
 * @param id - Id do imóvel.
 *
 * @returns Identificação e visibilidade do imóvel, ou `undefined`.
 */
export async function travarImovel(banco: Banco, id: string) {
	const [imovel] = await banco
		.select({
			id: imoveis.id,
			titulo: imoveis.titulo,
			tipo_imovel: imoveis.tipo_imovel,
			codigo_referencia: imoveis.codigo_referencia,
			criado_por: imoveis.criado_por,
			visivel_corretores: imoveis.visivel_corretores,
		})
		.from(imoveis)
		.where(eq(imoveis.id, id))
		.for("update");
	return imovel;
}

/**
 * Se o imóvel já tem um pedido de exclusão pendente.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 *
 * @returns `true` quando há um pedido pendente.
 */
export async function exclusaoPendente(banco: Banco, imovelId: string) {
	const [pedido] = await banco
		.select({ id: solicitacoes_exclusao.id })
		.from(solicitacoes_exclusao)
		.where(
			and(
				eq(solicitacoes_exclusao.imovel_id, imovelId),
				eq(solicitacoes_exclusao.status, "pendente"),
			),
		);
	return pedido !== undefined;
}

/**
 * Registra um pedido de exclusão.
 *
 * @param banco - Transação em curso.
 * @param pedido - Imóvel, código, título, autor e motivo.
 *
 * @returns O pedido registrado.
 */
export async function inserirExclusao(
	banco: Banco,
	pedido: typeof solicitacoes_exclusao.$inferInsert,
) {
	const [criado] = await banco.insert(solicitacoes_exclusao).values(pedido).returning();
	if (!criado) throw new Error("Pedido de exclusão não registrado.");
	return criado;
}

/**
 * Pedidos de exclusão de uma página, os mais recentes primeiro, com os nomes do autor e do revisor.
 *
 * @param banco - Conexão.
 * @param filtro - Recorte e página.
 *
 * @returns O total do recorte e os pedidos da página.
 */
export async function listarExclusoes(banco: Banco, filtro: FiltroPedidos) {
	const condicao = condicaoDe(solicitacoes_exclusao, filtro);
	const [contagem] = await banco
		.select({ total: count() })
		.from(solicitacoes_exclusao)
		.where(condicao);
	const dados = await banco
		.select({
			...getTableColumns(solicitacoes_exclusao),
			solicitante: usuarios.nome,
			revisor: revisores.nome,
		})
		.from(solicitacoes_exclusao)
		.innerJoin(usuarios, eq(usuarios.id, solicitacoes_exclusao.solicitado_por))
		.leftJoin(revisores, eq(revisores.id, solicitacoes_exclusao.revisado_por))
		.where(condicao)
		.orderBy(desc(solicitacoes_exclusao.criado_em), desc(solicitacoes_exclusao.id))
		.limit(POR_PAGINA)
		.offset((filtro.pagina - 1) * POR_PAGINA);
	return { total: contagem?.total ?? 0, dados };
}

/**
 * Imóvel de um pedido de exclusão, sem travar nada (para travar o imóvel antes do pedido).
 *
 * @param banco - Transação em curso.
 * @param id - Id do pedido.
 *
 * @returns O id do imóvel (nulo se ele foi excluído), ou `undefined` sem pedido.
 */
export async function imovelDaExclusao(banco: Banco, id: string) {
	const [pedido] = await banco
		.select({ imovel_id: solicitacoes_exclusao.imovel_id })
		.from(solicitacoes_exclusao)
		.where(eq(solicitacoes_exclusao.id, id));
	return pedido;
}

/**
 * Trava um pedido de exclusão até o fim da transação.
 *
 * @param banco - Transação em curso.
 * @param id - Id do pedido.
 *
 * @returns Situação e imóvel do pedido, ou `undefined`.
 */
export async function travarExclusao(banco: Banco, id: string) {
	const [pedido] = await banco
		.select({ status: solicitacoes_exclusao.status, imovel_id: solicitacoes_exclusao.imovel_id })
		.from(solicitacoes_exclusao)
		.where(eq(solicitacoes_exclusao.id, id))
		.for("update");
	return pedido;
}

/**
 * Grava a decisão sobre um pedido de exclusão.
 *
 * @param banco - Transação em curso.
 * @param id - Id do pedido.
 * @param decisao - Situação final e, na recusa, o motivo.
 * @param revisorId - Quem decidiu.
 */
export async function resolverExclusao(
	banco: Banco,
	id: string,
	decisao: Decisao,
	revisorId: string,
) {
	await banco
		.update(solicitacoes_exclusao)
		.set({
			status: decisao.status,
			motivo_recusa: decisao.motivo ?? null,
			revisado_por: revisorId,
			revisado_em: sql`now()`,
		})
		.where(eq(solicitacoes_exclusao.id, id));
}

/**
 * Aprova os pedidos de exclusão pendentes do imóvel, quando a gestão o exclui direto.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param imovelId - Id do imóvel.
 * @param revisorId - Quem excluiu.
 */
export async function aprovarExclusoesPendentes(banco: Banco, imovelId: string, revisorId: string) {
	await banco
		.update(solicitacoes_exclusao)
		.set({ status: "aprovada", revisado_por: revisorId, revisado_em: sql`now()` })
		.where(
			and(
				eq(solicitacoes_exclusao.imovel_id, imovelId),
				eq(solicitacoes_exclusao.status, "pendente"),
			),
		);
}

/**
 * Recusa os pedidos de edição pendentes de um imóvel que está sendo excluído: sem o imóvel, não há
 * mais o que aprovar.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param imovelId - Id do imóvel.
 * @param revisorId - Quem excluiu.
 */
export async function recusarEdicoesPendentes(banco: Banco, imovelId: string, revisorId: string) {
	await banco
		.update(solicitacoes_edicao)
		.set({
			status: "negada",
			motivo_recusa: MOTIVO_IMOVEL_EXCLUIDO,
			revisado_por: revisorId,
			revisado_em: sql`now()`,
		})
		.where(
			and(eq(solicitacoes_edicao.imovel_id, imovelId), eq(solicitacoes_edicao.status, "pendente")),
		);
}

/** Tabela dos pedidos de cada tipo. */
const TABELAS = { edicao: solicitacoes_edicao, exclusao: solicitacoes_exclusao } as const;

/** Tipo de pedido. */
export type TipoPedido = keyof typeof TABELAS;

/**
 * Quantos pedidos esperam decisão e quantas decisões quem pediu ainda não viu.
 *
 * @param banco - Conexão.
 * @param tipo - Tipo de pedido.
 * @param solicitadoPor - Só os pedidos deste usuário; sem ele, os pendentes de toda a equipe.
 *
 * @returns As duas contagens; sem autor, as novas são zero.
 */
export async function contar(banco: Banco, tipo: TipoPedido, solicitadoPor?: string) {
	const tabela = TABELAS[tipo];
	const pendente = eq(tabela.status, "pendente");
	const [pendentes, novas] = await Promise.all([
		banco.$count(
			tabela,
			and(pendente, solicitadoPor ? eq(tabela.solicitado_por, solicitadoPor) : undefined),
		),
		solicitadoPor ?
			banco.$count(
				tabela,
				and(
					ne(tabela.status, "pendente"),
					isNull(tabela.visto_em),
					eq(tabela.solicitado_por, solicitadoPor),
				),
			)
		:	0,
	]);
	return { pendentes, novas };
}

/**
 * Marca como vistas as decisões que quem pediu tem na tela. Pedidos pendentes, de outra pessoa ou
 * já vistos não mudam.
 *
 * @param banco - Conexão.
 * @param tipo - Tipo de pedido.
 * @param ids - Pedidos na tela.
 * @param usuarioId - Quem pediu.
 *
 * @returns Quantas decisões passaram a vistas.
 */
export async function marcarVistas(
	banco: Banco,
	tipo: TipoPedido,
	ids: string[],
	usuarioId: string,
): Promise<number> {
	const tabela = TABELAS[tipo];
	const vistas = await banco
		.update(tabela)
		.set({ visto_em: sql`now()` })
		.where(
			and(
				inArray(tabela.id, ids),
				eq(tabela.solicitado_por, usuarioId),
				ne(tabela.status, "pendente"),
				isNull(tabela.visto_em),
			),
		)
		.returning({ id: tabela.id });
	return vistas.length;
}
