// Feed do Grupo OLX (VRSync): conferência dos imóveis selecionados e o XML exportado.
import { conexaoPadrao } from "../comum/conexao";

import { prepararFeed } from "./grupoOlx";
import * as repositorio from "./repositorio";

/**
 * Monta o feed com os imóveis marcados para os portais e o contato público da imobiliária
 * (`OLX_CONTATO_*`).
 *
 * @returns O relatório de pendências por imóvel, se o feed é exportável e o XML.
 */
export async function feedGrupoOlx() {
	const imoveis = await repositorio.imoveisParaPortais(conexaoPadrao().executor);
	return prepararFeed(imoveis, {
		nome: process.env.OLX_CONTATO_NOME,
		email: process.env.OLX_CONTATO_EMAIL,
		telefone: process.env.OLX_CONTATO_TELEFONE,
	});
}
