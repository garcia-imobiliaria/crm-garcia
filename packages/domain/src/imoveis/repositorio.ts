// Consultas dos imóveis e do catálogo de características. Só este arquivo conhece as tabelas; o
// serviço decide o resto.
import { getTableColumns } from "drizzle-orm";

import { schema } from "@crm/database";

import type { Banco } from "@crm/database";

const { caracteristicas, imoveis } = schema;

/**
 * Catálogo completo de características, inclusive as desativadas (imóveis antigos as mantêm).
 *
 * @param banco - Conexão.
 *
 * @returns As características na ordem de exibição.
 */
export function catalogoCaracteristicas(banco: Banco) {
	return banco
		.select(getTableColumns(caracteristicas))
		.from(caracteristicas)
		.orderBy(caracteristicas.ordem, caracteristicas.codigo);
}

/**
 * Tipos de imóvel já cadastrados, inclusive os importados fora da lista de base.
 *
 * @param banco - Conexão.
 *
 * @returns Os tipos, sem repetição.
 */
export async function tiposCadastrados(banco: Banco) {
	const linhas = await banco
		.selectDistinct({ tipo: imoveis.tipo_imovel })
		.from(imoveis)
		.orderBy(imoveis.tipo_imovel);
	return linhas.map((linha) => linha.tipo);
}
