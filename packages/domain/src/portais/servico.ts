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
async function feedGrupoOlx() {
	const imoveis = await repositorio.imoveisParaPortais(conexaoPadrao().banco);
	return prepararFeed(imoveis, {
		nome: process.env.OLX_CONTATO_NOME,
		email: process.env.OLX_CONTATO_EMAIL,
		telefone: process.env.OLX_CONTATO_TELEFONE,
		site: process.env.SITE_URL,
	});
}

/**
 * Token que o portal manda para ler os anúncios.
 *
 * @returns O token, ou `undefined` com o envio desligado (`OLX_FEED_TOKEN` ausente ou com menos de
 *   32 caracteres).
 */
export function tokenDoFeed(): string | undefined {
	const token = process.env.OLX_FEED_TOKEN ?? "";
	return token.length >= 32 ? token : undefined;
}

/**
 * Entrega os anúncios ao portal e guarda quando ele os leu.
 *
 * @returns O feed; sem `xml` quando não há anúncio pronto.
 */
export async function entregarAoPortal() {
	const feed = await feedGrupoOlx();
	const entregues = feed.exportavel ? feed.imoveis.filter((imovel) => !imovel.erros.length) : [];
	await repositorio.registrarLeitura(conexaoPadrao().banco, entregues.length);
	return feed;
}

/**
 * Conferência do feed no painel, para a gestão.
 *
 * @param usuario - Quem confere.
 *
 * @returns O relatório de pendências por imóvel, se o feed é exportável, o XML, se o envio está
 *   ligado e a última leitura do portal.
 */
export async function conferirGrupoOlx(usuario: Usuario) {
	exigirPerfil(usuario, ...GESTAO);
	return {
		...(await feedGrupoOlx()),
		ligado: tokenDoFeed() !== undefined,
		ultima_leitura: await repositorio.ultimaLeitura(conexaoPadrao().banco),
	};
}
