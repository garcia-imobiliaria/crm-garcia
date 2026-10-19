// Consulta dos imóveis selecionados para os portais, com fotos, características e mídias. Fica
// em SQL até o tipo `Imovel` derivar do schema (módulo de imóveis): o feed lê as colunas como o
// `pg` as entrega.
import type { Executor } from "../comum/tipos";

import type { ImovelPortal } from "./grupoOlx";

/**
 * Imóveis marcados para os portais, cada um com as fotos (capa primeiro), as características do
 * catálogo e as mídias.
 *
 * @param executor - Conexão.
 *
 * @returns Os imóveis em ordem de código de referência.
 */
export async function imoveisParaPortais(executor: Executor) {
	const { rows } = await executor.query<ImovelPortal>(`SELECT i.*,
      COALESCE((SELECT jsonb_agg(f ORDER BY f.is_capa DESC,f.ordem,f.id) FROM imovel_fotos f WHERE f.imovel_id=i.id),'[]') fotos,
      COALESCE((SELECT jsonb_agg(c ORDER BY c.ordem,c.codigo) FROM caracteristicas c JOIN imovel_caracteristicas ic ON ic.caracteristica_codigo=c.codigo WHERE ic.imovel_id=i.id),'[]') caracteristicas,
      COALESCE((SELECT jsonb_agg(m) FROM imovel_midias m WHERE m.imovel_id=i.id),'[]') midias
      FROM imoveis i WHERE i.publicar_portais=TRUE ORDER BY i.codigo_referencia,i.id`);
	return rows;
}
