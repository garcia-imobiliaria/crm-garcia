// Feed do Grupo OLX (VRSync): conferência dos imóveis selecionados e o XML exportado.
import { exigirPerfil, GESTAO } from "../acesso/perfis";
import { conexaoPadrao } from "../comum/conexao";

import { prepararFeed } from "./grupoOlx";
import * as repositorio from "./repositorio";

import type { Usuario } from "../comum/tipos";

/**
 * Monta o feed com os imóveis marcados para os portais e o contato público da imobiliária
 * (`OLX_CONTATO_*`). As fotos guardadas saem pelo endereço do site (`SITE_URL`).
 *
 * @returns O relatório de pendências por imóvel, se o feed é exportável e o XML.
 */
export async function feedGrupoOlx() {
	const imoveis = await repositorio.imoveisParaPortais(conexaoPadrao().banco);
	return prepararFeed(imoveis, {
		nome: process.env.OLX_CONTATO_NOME,
		email: process.env.OLX_CONTATO_EMAIL,
		telefone: process.env.OLX_CONTATO_TELEFONE,
		site: process.env.SITE_URL,
	});
}

/**
 * Conferência do feed no painel, para a gestão.
 *
 * @param usuario - Quem confere.
 *
 * @returns O relatório de pendências por imóvel, se o feed é exportável e o XML.
 */
export async function conferirGrupoOlx(usuario: Usuario) {
	exigirPerfil(usuario, ...GESTAO);
	return feedGrupoOlx();
}
