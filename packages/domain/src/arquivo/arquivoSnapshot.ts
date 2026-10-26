import * as imoveisRepositorio from "../imoveis/repositorio";

import type { Banco } from "@crm/database";

/**
 * Características do catálogo correspondentes aos códigos, como o Arquivo as guarda.
 *
 * @param banco - Conexão ou transação.
 * @param codigos - Códigos das características.
 *
 * @returns Código, nome, categoria e grupo de cada uma, na ordem do catálogo.
 */
async function caracteristicas(banco: Banco, codigos: string[]) {
	const encontradas = await imoveisRepositorio.caracteristicasPorCodigo(banco, codigos);
	return encontradas.map(({ codigo, nome, categoria, grupo }) => ({
		codigo,
		nome,
		categoria,
		grupo,
	}));
}
export { caracteristicas };
