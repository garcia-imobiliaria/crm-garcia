// Consultas do Arquivo (`arquivo_eventos`) e do que um fechamento ou uma reabertura lê ou grava
// no imóvel. Só este arquivo conhece as tabelas; o serviço decide o resto.
import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";

import { schema } from "@crm/database";

import type { Banco } from "@crm/database";

import type { DadosImovel, Executor } from "../comum/tipos";
import type { FotoNova } from "../imoveis/repositorio";

const { arquivo_eventos, arquivo_fotos, imovel_caracteristicas, imoveis } = schema;

/** Dados guardados num evento do Arquivo: o imóvel como estava. As fotos ficam em `arquivo_fotos`. */
export type DadosEvento = Omit<DadosImovel, "fotos">;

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
 * Copia a galeria do imóvel para as fotos do evento, na mesma ordem e com a mesma capa. As cópias
 * apontam para os mesmos objetos: nenhum arquivo é duplicado.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param eventoId - Id do evento.
 * @param imovelId - Id do imóvel.
 */
export async function copiarGaleria(banco: Banco, eventoId: string, imovelId: string) {
	await banco.execute(sql`
		INSERT INTO arquivo_fotos (evento_id, objeto_id, link, titulo, ordem, is_capa)
		SELECT ${eventoId}, objeto_id, link, titulo,
			(row_number() OVER (ORDER BY is_capa DESC, ordem, id) - 1)::smallint, is_capa
		FROM imovel_fotos WHERE imovel_id = ${imovelId}`);
}

/**
 * Grava os links como fotos do evento; o primeiro é a capa.
 *
 * @param banco - Transação em curso.
 * @param eventoId - Id do evento.
 * @param links - URLs na ordem recebida.
 */
export async function inserirLinks(banco: Banco, eventoId: string, links: string[]) {
	if (!links.length) return;
	await banco
		.insert(arquivo_fotos)
		.values(
			links.map((link, ordem) => ({ evento_id: eventoId, link, ordem, is_capa: ordem === 0 })),
		);
}

/**
 * Fotos do evento, capa primeiro, com o objeto de cada uma.
 *
 * @param banco - Conexão ou transação.
 * @param eventoId - Id do evento.
 *
 * @returns As fotos.
 */
function linhasDasFotos(banco: Banco, eventoId: string) {
	return banco
		.select({
			id: arquivo_fotos.id,
			url: sql<string>`${arquivo_fotos.url}`,
			ordem: arquivo_fotos.ordem,
			is_capa: arquivo_fotos.is_capa,
			titulo: arquivo_fotos.titulo,
			objeto_id: arquivo_fotos.objeto_id,
			link: arquivo_fotos.link,
		})
		.from(arquivo_fotos)
		.where(eq(arquivo_fotos.evento_id, eventoId))
		.orderBy(desc(arquivo_fotos.is_capa), arquivo_fotos.ordem, arquivo_fotos.id);
}

/**
 * Fotos do evento como a resposta as mostra.
 *
 * @param banco - Conexão.
 * @param eventoId - Id do evento.
 *
 * @returns Id, URL, ordem, capa, título e se a foto está no armazenamento.
 */
export async function fotosDoEvento(banco: Banco, eventoId: string) {
	const linhas = await linhasDasFotos(banco, eventoId);
	return linhas.map(({ objeto_id: objetoId, link: _link, ...foto }) => ({
		...foto,
		armazenada: objetoId !== null,
	}));
}

/**
 * Fotos do evento como uma galeria nova as recebe: objeto ou link, e o título.
 *
 * @param banco - Transação em curso.
 * @param eventoId - Id do evento.
 *
 * @returns As fotos, capa primeiro.
 */
export async function fotosParaGaleria(banco: Banco, eventoId: string): Promise<FotoNova[]> {
	const linhas = await linhasDasFotos(banco, eventoId);
	return linhas.flatMap(({ objeto_id: objetoId, link, titulo }): FotoNova[] => {
		if (objetoId) return [{ objeto_id: objetoId, titulo }];
		return link ? [{ link, titulo }] : [];
	});
}

/**
 * Autores dos eventos que guardam um objeto.
 *
 * @param banco - Conexão.
 * @param objetoId - Id do objeto.
 *
 * @returns Um registro por evento.
 */
export function eventosDoObjeto(banco: Banco, objetoId: string) {
	return banco
		.select({ criado_por: arquivo_eventos.criado_por })
		.from(arquivo_fotos)
		.innerJoin(arquivo_eventos, eq(arquivo_eventos.id, arquivo_fotos.evento_id))
		.where(eq(arquivo_fotos.objeto_id, objetoId));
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
	dados: Record<string, unknown>;
	data_evento: string;
	origem: string;
	imovel_id: string | null;
	foto_capa: string | null;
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
		`SELECT e.id,e.dados,e.data_evento::text AS data_evento,e.origem,e.imovel_id,(SELECT f.url FROM arquivo_fotos f WHERE f.evento_id=e.id ORDER BY f.is_capa DESC,f.ordem,f.id LIMIT 1) AS foto_capa ${origem} ORDER BY e.data_evento DESC,e.criado_em DESC,e.id LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
		[...valores, pagina.limite, pagina.deslocamento],
	);
	return { total: contagem[0]?.total ?? 0, eventos: rows };
}
