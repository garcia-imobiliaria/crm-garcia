// Consultas do Arquivo (`arquivo_eventos`) e do que um fechamento ou uma reabertura lê ou grava
// no imóvel. Só este arquivo conhece as tabelas; o serviço decide o resto.
import { desc, eq, sql } from "drizzle-orm";

import { schema } from "@crm/database";

import type { Banco } from "@crm/database";

import type { DadosImovel } from "../comum/tipos";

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
 * Grava as fotos de um imóvel recriado; a primeira é a capa.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 * @param urls - URLs na ordem da galeria.
 */
export async function inserirFotos(banco: Banco, imovelId: string, urls: string[]) {
	if (!urls.length) return;
	await banco
		.insert(imovel_fotos)
		.values(urls.map((url, ordem) => ({ imovel_id: imovelId, url, ordem, is_capa: ordem === 0 })));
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
