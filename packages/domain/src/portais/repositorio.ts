// Consulta dos imóveis selecionados para os portais, com fotos, características e mídias. As
// subconsultas citam `imoveis.id` por extenso: numa consulta de uma tabela só o Drizzle escreve a
// coluna sem a tabela, e `id` passaria a ser o da foto.
import { eq, getTableColumns, sql } from "drizzle-orm";

import { schema } from "@crm/database";

import type { Banco } from "@crm/database";

import type { Caracteristica } from "../comum/tipos";

const { imoveis } = schema;

/**
 * Imóveis marcados para os portais, cada um com as fotos (capa primeiro), as características do
 * catálogo e as mídias.
 *
 * @param banco - Conexão.
 *
 * @returns Os imóveis em ordem de código de referência.
 */
export function imoveisParaPortais(banco: Banco) {
	return banco
		.select({
			...getTableColumns(imoveis),
			fotos: sql<
				{ url: string; titulo: string | null }[]
			>`COALESCE((SELECT jsonb_agg(f ORDER BY f.is_capa DESC,f.ordem,f.id) FROM imovel_fotos f WHERE f.imovel_id=imoveis.id),'[]')`,
			caracteristicas: sql<
				Caracteristica[]
			>`COALESCE((SELECT jsonb_agg(c ORDER BY c.ordem,c.codigo) FROM caracteristicas c JOIN imovel_caracteristicas ic ON ic.caracteristica_codigo=c.codigo WHERE ic.imovel_id=imoveis.id),'[]')`,
			midias: sql<
				{ tipo: string; url: string }[]
			>`COALESCE((SELECT jsonb_agg(m) FROM imovel_midias m WHERE m.imovel_id=imoveis.id),'[]')`,
		})
		.from(imoveis)
		.where(eq(imoveis.publicar_portais, true))
		.orderBy(imoveis.codigo_referencia, imoveis.id);
}
