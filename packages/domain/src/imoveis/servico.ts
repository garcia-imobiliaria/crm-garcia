// Operações dos imóveis. O cadastro, a edição e a ficha ainda passam pelos serviços em `pg` cru
// (`alterarImovel`, `fichaCompleta`); migram para cá com o repositório em Drizzle.
import { conexaoPadrao } from "../comum/conexao";

import { grupoTipo, TIPOS_BASE } from "./caracteristicas";
import * as repositorio from "./repositorio";

/**
 * Catálogo de características e os tipos de imóvel com o grupo de cada um (os de base e os já
 * cadastrados).
 *
 * @returns As características e os tipos.
 */
export async function catalogo() {
	const { banco } = conexaoPadrao();
	const [dados, cadastrados] = await Promise.all([
		repositorio.catalogoCaracteristicas(banco),
		repositorio.tiposCadastrados(banco),
	]);
	const tipos = [...new Set([...TIPOS_BASE, ...cadastrados])].map((valor) => ({
		valor,
		grupo: grupoTipo(valor),
	}));
	return { dados, tipos };
}
