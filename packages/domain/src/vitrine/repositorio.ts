// Consultas da vitrine pública. Só imóveis publicados, ativos e disponíveis (ou reservados)
// entram; a busca sem acento e por faixa de preço fica em SQL, montada a partir dos critérios já
// validados pelo serviço.
import { colunaSemAcento } from "../comum/acentos";

import type { Executor, Imovel } from "../comum/tipos";

/**
 * Condição dos imóveis que a vitrine mostra, sobre `imoveis i`: a regra de "no site", que o filtro
 * do catálogo também usa. No painel, `apps/web/lib/publicacao.ts`.
 */
export const ELEGIVEL =
	"i.publicado_site=TRUE AND i.ativo IS DISTINCT FROM FALSE AND i.status IN ('disponivel','reservado')";

/**
 * Condição das fotos que qualquer pessoa pode abrir, sobre `imoveis i`: as da vitrine e as dos
 * imóveis que vão para os portais, que leem cada foto pelo endereço público.
 */
const FOTO_PUBLICA =
	"(i.publicado_site=TRUE OR i.publicar_portais=TRUE) AND i.ativo IS DISTINCT FROM FALSE AND i.status IN ('disponivel','reservado')";

/** Linha da vitrine: o imóvel com as URLs das fotos e os nomes das características. */
export interface ImovelPublico extends Imovel {
	fotos: { url: string | null }[];
	caracteristicas: { nome: string }[];
}

/** Critérios da busca pública, já validados e normalizados. */
export interface CriteriosVitrine {
	/** Texto sem acento, em minúsculas, com `%`, `_` e `\` escapados. */
	busca?: string;
	finalidade?: "venda" | "aluguel";

	/** Tipo sem acento, em minúsculas, com espaços no lugar de `_`. */
	tipo?: string;
	quartos?: number;

	/** Preço máximo na finalidade escolhida. */
	maximo?: number;

	/** Célula de região (latitude e longitude × 100, arredondadas para baixo). */
	regiao?: [number, number];
}

const SELECT = `SELECT i.*, COALESCE((SELECT jsonb_agg(jsonb_build_object('url',f.url) ORDER BY f.is_capa DESC,f.ordem,f.id) FROM imovel_fotos f WHERE f.imovel_id=i.id),'[]') fotos, COALESCE((SELECT jsonb_agg(jsonb_build_object('nome',c.nome)) FROM caracteristicas c JOIN imovel_caracteristicas ic ON ic.caracteristica_codigo=c.codigo WHERE ic.imovel_id=i.id),'[]') caracteristicas FROM imoveis i`;

/**
 * Monta a condição SQL dos critérios.
 *
 * @param criterios - Critérios validados.
 * @param comRegiao - Inclui o filtro de região (a lista de regiões é contada sem ele).
 *
 * @returns A condição e os valores dos parâmetros.
 */
function filtro(criterios: CriteriosVitrine, comRegiao: boolean) {
	const valores: unknown[] = [];
	const condicoes = [ELEGIVEL];
	const adicionar = (sql: string, valor: unknown) => {
		valores.push(valor);
		condicoes.push(sql.replace("?", `$${String(valores.length)}`));
	};
	if (criterios.busca !== undefined)
		adicionar(
			`${colunaSemAcento("concat_ws(' ',i.titulo,i.bairro,i.cidade,i.codigo_referencia)")} LIKE ?`,
			`%${criterios.busca}%`,
		);
	if (criterios.finalidade)
		adicionar("? = ANY(string_to_array(i.finalidade,'_'))", criterios.finalidade);
	if (criterios.tipo !== undefined)
		adicionar(`${colunaSemAcento("replace(i.tipo_imovel,'_',' ')")} = ?`, criterios.tipo);
	if (criterios.quartos !== undefined) adicionar("i.quartos >= ?", criterios.quartos);
	if (criterios.maximo !== undefined && criterios.finalidade) {
		condicoes.push(
			"i.mostrar_valor_site IS DISTINCT FROM FALSE",
			`(i.dados_complementares->>'exibir_valor_${criterios.finalidade}') IS DISTINCT FROM 'false'`,
		);
		adicionar(`i.valor_${criterios.finalidade} <= ?`, criterios.maximo);
	}
	if (comRegiao && criterios.regiao) {
		adicionar("floor(i.latitude * 100) = ?", criterios.regiao[0]);
		adicionar("floor(i.longitude * 100) = ?", criterios.regiao[1]);
	}
	return { where: `WHERE ${condicoes.join(" AND ")}`, valores };
}

/**
 * Localização dos imóveis da busca, para agrupar em regiões públicas (sem o filtro de região).
 *
 * @param executor - Conexão.
 * @param criterios - Critérios validados.
 *
 * @returns Coordenadas, bairro e cidade de cada imóvel.
 */
export async function localizacoes(executor: Executor, criterios: CriteriosVitrine) {
	const { where, valores } = filtro(criterios, false);
	const { rows } = await executor.query<
		Pick<Imovel, "latitude" | "longitude" | "bairro" | "cidade">
	>(`SELECT i.latitude,i.longitude,i.bairro,i.cidade FROM imoveis i ${where}`, valores);
	return rows;
}

/**
 * Imóveis de uma página da busca, os mais novos primeiro.
 *
 * @param executor - Conexão.
 * @param criterios - Critérios validados.
 * @param pagina - Tamanho e deslocamento da página.
 * @param pagina.limite - Imóveis por página.
 * @param pagina.deslocamento - Imóveis antes da página.
 *
 * @returns O total da busca e os imóveis da página.
 */
export async function buscar(
	executor: Executor,
	criterios: CriteriosVitrine,
	pagina: { limite: number; deslocamento: number },
) {
	const { where, valores } = filtro(criterios, true);
	const { rows: contagem } = await executor.query<{ total: number }>(
		`SELECT count(*)::int AS total FROM imoveis i ${where}`,
		valores,
	);
	const { rows } = await executor.query<ImovelPublico>(
		`${SELECT} ${where} ORDER BY i.criado_em DESC,i.id LIMIT $${String(valores.length + 1)} OFFSET $${String(valores.length + 2)}`,
		[...valores, pagina.limite, pagina.deslocamento],
	);
	return { total: contagem[0]?.total ?? 0, imoveis: rows };
}

/**
 * Tipos dos imóveis publicados, para o filtro da vitrine.
 *
 * @param executor - Conexão.
 *
 * @returns Os tipos, sem repetição.
 */
export async function tiposPublicados(executor: Executor) {
	const { rows } = await executor.query<{ tipo_imovel: string }>(
		`SELECT DISTINCT i.tipo_imovel FROM imoveis i WHERE ${ELEGIVEL} ORDER BY i.tipo_imovel`,
	);
	return rows.map((linha) => linha.tipo_imovel);
}

/**
 * Um imóvel publicado.
 *
 * @param executor - Conexão.
 * @param id - Id do imóvel.
 *
 * @returns O imóvel com fotos e características, ou `undefined` fora da vitrine.
 */
export async function publicado(executor: Executor, id: string) {
	const { rows } = await executor.query<ImovelPublico>(`${SELECT} WHERE ${ELEGIVEL} AND i.id=$1`, [
		id,
	]);
	return rows[0];
}

/**
 * Se o objeto é uma foto da galeria de um imóvel publicado no site ou marcado para os portais.
 *
 * @param executor - Conexão.
 * @param objetoId - Id do objeto.
 *
 * @returns `true` quando a foto é pública.
 */
export async function fotoPublicada(executor: Executor, objetoId: string) {
	const { rowCount } = await executor.query(
		`SELECT 1 FROM imovel_fotos f JOIN imoveis i ON i.id=f.imovel_id WHERE ${FOTO_PUBLICA} AND f.objeto_id=$1 LIMIT 1`,
		[objetoId],
	);
	return Boolean(rowCount);
}
