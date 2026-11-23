// Consultas do Arquivo (`arquivo_eventos`) e do que um fechamento ou uma reabertura lê ou grava
// no imóvel. Só este arquivo conhece as tabelas; o serviço decide o resto.
import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";

import { schema } from "@crm/database";

import type { Banco } from "@crm/database";

import type { DadosImovel, Executor } from "../comum/tipos";

const { arquivo_eventos, imovel_caracteristicas, imovel_fotos, imoveis } = schema;

/** Dados guardados num evento do Arquivo: o imóvel como estava, com as fotos por URL. */
export type DadosEvento = Omit<DadosImovel, "fotos"> & { fotos?: (string | { url: string })[] };

/**
 * Códigos das características do imóvel.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 *
 * @returns Os códigos.
 */
export async function codigosCaracteristicas(banco: Banco, imovelId: string) {
	const linhas = await banco
		.select({ codigo: imovel_caracteristicas.caracteristica_codigo })
		.from(imovel_caracteristicas)
		.where(eq(imovel_caracteristicas.imovel_id, imovelId));
	return linhas.map((linha) => linha.codigo);
}

/**
 * Fotos do imóvel na ordem da galeria, capa primeiro.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 *
 * @returns URL e título de cada foto.
 */
export function fotosDoImovel(banco: Banco, imovelId: string) {
	return banco
		.select({ url: imovel_fotos.url, titulo: imovel_fotos.titulo })
		.from(imovel_fotos)
		.where(eq(imovel_fotos.imovel_id, imovelId))
		.orderBy(desc(imovel_fotos.is_capa), imovel_fotos.ordem, imovel_fotos.id);
}

/**
 * Registra no Arquivo o fechamento feito pela imobiliária.
 *
 * @param banco - Transação em curso.
 * @param evento - Imóvel, dados do imóvel no fechamento, data, autor e comissão.
 *
 * @returns O id do evento.
 */
export async function inserirFechamento(
	banco: Banco,
	evento: Omit<typeof arquivo_eventos.$inferInsert, "origem">,
): Promise<string> {
	const [criado] = await banco
		.insert(arquivo_eventos)
		.values({ ...evento, origem: "imobiliaria" })
		.returning({ id: arquivo_eventos.id });
	if (!criado) throw new Error("Fechamento não registrado.");
	return criado.id;
}

/**
 * Marca o imóvel como vendido ou alugado e o tira do site e dos portais.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param imovelId - Id do imóvel.
 * @param status - `vendido` ou `alugado`.
 */
export async function encerrarImovel(banco: Banco, imovelId: string, status: string) {
	await banco
		.update(imoveis)
		.set({
			status,
			publicado_site: false,
			publicar_portais: false,
			atualizado_em: sql`clock_timestamp()`,
		})
		.where(eq(imoveis.id, imovelId));
}

/**
 * Devolve o imóvel ao estoque, ativo e fora do site e dos portais.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param imovelId - Id do imóvel.
 */
export async function reativarImovel(banco: Banco, imovelId: string) {
	await banco
		.update(imoveis)
		.set({ status: "disponivel", ativo: true, publicado_site: false, publicar_portais: false })
		.where(eq(imoveis.id, imovelId));
}

/**
 * Trava um evento do Arquivo até o fim da transação.
 *
 * @param banco - Transação em curso.
 * @param id - Id do evento.
 *
 * @returns Autor, imóveis vinculados e dados do evento, ou `undefined`.
 */
export async function travarEvento(banco: Banco, id: string) {
	const [evento] = await banco
		.select({
			id: arquivo_eventos.id,
			imovel_id: arquivo_eventos.imovel_id,
			reaberto_imovel_id: arquivo_eventos.reaberto_imovel_id,
			criado_por: arquivo_eventos.criado_por,
			dados: sql<DadosEvento>`${arquivo_eventos.dados}`,
		})
		.from(arquivo_eventos)
		.where(eq(arquivo_eventos.id, id))
		.for("update");
	return evento;
}

/**
 * Fechamento mais recente que a imobiliária registrou para o imóvel.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param imovelId - Id do imóvel.
 *
 * @returns O id do evento, ou `undefined` se o imóvel nunca foi fechado pela imobiliária.
 */
export async function ultimoFechamento(banco: Banco, imovelId: string) {
	const [evento] = await banco
		.select({ id: arquivo_eventos.id })
		.from(arquivo_eventos)
		.where(and(eq(arquivo_eventos.imovel_id, imovelId), eq(arquivo_eventos.origem, "imobiliaria")))
		.orderBy(desc(arquivo_eventos.criado_em), desc(arquivo_eventos.id))
		.limit(1);
	return evento?.id;
}

/**
 * Liga o evento ao imóvel que o reabriu.
 *
 * @param banco - Transação em curso.
 * @param id - Id do evento.
 * @param imovelId - Id do imóvel reaberto.
 */
export async function marcarReaberto(banco: Banco, id: string, imovelId: string) {
	await banco
		.update(arquivo_eventos)
		.set({ reaberto_imovel_id: imovelId, reaberto_em: sql`now()` })
		.where(eq(arquivo_eventos.id, id));
}

/**
 * Evento do Arquivo com todas as colunas.
 *
 * @param banco - Conexão.
 * @param id - Id do evento.
 *
 * @returns O evento, ou `undefined`.
 */
export async function buscarEvento(banco: Banco, id: string) {
	const [evento] = await banco
		.select(getTableColumns(arquivo_eventos))
		.from(arquivo_eventos)
		.where(eq(arquivo_eventos.id, id));
	return evento;
}

/**
 * Quem pode ver o imóvel vinculado a um evento novo.
 *
 * @param banco - Transação em curso.
 * @param id - Id do imóvel.
 *
 * @returns Autor e visibilidade do imóvel, ou `undefined`.
 */
export async function visibilidadeImovel(banco: Banco, id: string) {
	const [imovel] = await banco
		.select({ criado_por: imoveis.criado_por, visivel_corretores: imoveis.visivel_corretores })
		.from(imoveis)
		.where(eq(imoveis.id, id));
	return imovel;
}

/**
 * Registra um evento histórico no Arquivo.
 *
 * @param banco - Transação em curso.
 * @param evento - Dados do imóvel, data, origem, autor e imóvel vinculado.
 *
 * @returns O evento registrado.
 */
export async function inserirEvento(banco: Banco, evento: typeof arquivo_eventos.$inferInsert) {
	const [criado] = await banco.insert(arquivo_eventos).values(evento).returning();
	if (!criado) throw new Error("Evento do Arquivo não registrado.");
	return criado;
}

/** Evento como a lista do Arquivo o lê. */
export interface EventoListado {
	id: string;
	dados: Record<string, unknown> & {
		foto_capa?: string | null;
		fotos?: { url: string; is_capa?: boolean }[];
	};
	data_evento: string;
	origem: string;
	imovel_id: string | null;
}

/**
 * Eventos de uma página, os mais recentes primeiro. Os filtros do catálogo de imóveis valem sobre
 * os dados guardados (`i`), por isso a consulta é montada em SQL com os parâmetros recebidos.
 *
 * @param executor - Conexão.
 * @param where - Condição com os parâmetros numerados, sobre `e` (evento) e `i` (imóvel guardado).
 * @param valores - Valores dos parâmetros.
 * @param pagina - Tamanho e deslocamento da página.
 * @param pagina.limite - Eventos por página.
 * @param pagina.deslocamento - Eventos antes da página.
 *
 * @returns O total do recorte e os eventos da página.
 */
export async function listarEventos(
	executor: Executor,
	where: string,
	valores: unknown[],
	pagina: { limite: number; deslocamento: number },
) {
	const origem = `FROM arquivo_eventos e CROSS JOIN LATERAL jsonb_populate_record(NULL::imoveis,e.dados - 'id') i ${where}`;
	const { rows: contagem } = await executor.query<{ total: number }>(
		`SELECT count(*)::int AS total ${origem}`,
		valores,
	);
	const { rows } = await executor.query<EventoListado>(
		`SELECT e.id,e.dados,e.data_evento::text AS data_evento,e.origem,e.imovel_id ${origem} ORDER BY e.data_evento DESC,e.criado_em DESC,e.id LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
		[...valores, pagina.limite, pagina.deslocamento],
	);
	return { total: contagem[0]?.total ?? 0, eventos: rows };
}
