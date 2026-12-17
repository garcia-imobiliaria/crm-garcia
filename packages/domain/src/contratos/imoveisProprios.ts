// Imóveis da própria imobiliária: a gestão escolhe, por proprietário, todos ou alguns imóveis;
// sem regra, valem os proprietários padrão (a imobiliária e o sócio). A lista de contratos marca
// esses imóveis; contratos e versões gravadas não mudam.
import { ownedPropertySettings } from "@crm/shared";

import { exigirPerfil, GESTAO } from "../acesso/perfis";
import { conexaoPadrao, emTransacao } from "../comum/conexao";

import * as repositorio from "./repositorio";
import { ErroContrato } from "./validacaoContrato";

import type { Banco } from "@crm/database";
import type { OwnedPropertyData } from "@crm/shared";

import type { Usuario } from "../comum/tipos";

/** Nomes, sem acento nem pontuação, dos proprietários que são da imobiliária por padrão. */
const PROPRIETARIOS_PADRAO = new Set([
	"nivaldo garcia neto",
	"garcia negocios imobiliarios ltda",
	"garcia negocios imobiliarios",
	"garcia imoveis",
]);

/**
 * Nome comparável: sem acentos, pontuação nem espaços repetidos, em minúsculas.
 *
 * @param nome - Nome do contato.
 *
 * @returns O nome normalizado.
 */
function normalizar(nome: string): string {
	return nome
		.normalize("NFD")
		.replaceAll(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replaceAll(/[.,]/g, "")
		.replaceAll(/\s+/g, " ")
		.trim();
}

/**
 * Regras gravadas e os proprietários com os imóveis deles.
 *
 * @param banco - Conexão ou transação.
 * @param travar - Trava a configuração até o fim da transação.
 *
 * @returns A configuração completa.
 */
export async function carregarProprios(banco: Banco, travar = false): Promise<OwnedPropertyData> {
	const configuracao = await repositorio.lerRegrasProprios(banco, travar);
	if (!configuracao) throw new Error("Configuração de imóveis próprios ausente.");
	const proprietarios = await repositorio.proprietariosComImoveis(banco);
	return {
		...configuracao,
		proprietarios: proprietarios.map((proprietario) => ({
			...proprietario,
			padrao: PROPRIETARIOS_PADRAO.has(normalizar(proprietario.nome)),
		})),
	};
}

/**
 * Configuração de imóveis próprios, para a gestão.
 *
 * @param usuario - Usuário autenticado.
 *
 * @returns A configuração completa.
 */
export function lerImoveisProprios(usuario: Usuario): Promise<OwnedPropertyData> {
	exigirPerfil(usuario, ...GESTAO);
	return carregarProprios(conexaoPadrao().banco);
}

/**
 * Ids dos imóveis próprios: os escolhidos nas regras e, sem regra, os dos proprietários padrão
 * (inclusive imóveis cadastrados depois).
 *
 * @param configuracao - Configuração completa.
 *
 * @returns Os ids.
 */
export function idsProprios(configuracao: OwnedPropertyData): Set<string> {
	const ids = new Set<string>();
	for (const proprietario of configuracao.proprietarios) {
		const regra = configuracao.regras.find((item) => item.contato_id === proprietario.id);
		if (regra?.adicionado === false) continue;
		for (const imovel of proprietario.imoveis)
			if (regra ? regra.todos || regra.imoveis.includes(imovel.id) : proprietario.padrao)
				ids.add(imovel.id);
	}
	return ids;
}

/**
 * Substitui as regras, recusando a versão desatualizada.
 *
 * @param usuario - Usuário autenticado (gestão).
 * @param entrada - Corpo recebido (`versao` e `regras`).
 *
 * @returns A configuração gravada.
 */
export async function gravarImoveisProprios(
	usuario: Usuario,
	entrada: unknown,
): Promise<OwnedPropertyData> {
	exigirPerfil(usuario, ...GESTAO);
	const recebido = ownedPropertySettings.safeParse(entrada);
	if (!recebido.success) throw new ErroContrato("Revise a seleção dos imóveis próprios.");
	const { versao, regras } = recebido.data;
	if (new Set(regras.map((regra) => regra.contato_id)).size !== regras.length)
		throw new ErroContrato("Proprietário repetido.");
	return emTransacao(async (conexao) => {
		const atual = await carregarProprios(conexao.banco, true);
		if (atual.versao !== versao)
			throw new ErroContrato("Configuração alterada por outra pessoa. Recarregue a página.", 409);
		for (const regra of regras) {
			if (regra.adicionado === false && (regra.todos || regra.imoveis.length))
				throw new ErroContrato(
					"Remova os imóveis próprios deste contato antes de removê-lo da lista.",
				);
			const proprietario = atual.proprietarios.find((item) => item.id === regra.contato_id);
			if (!proprietario) throw new ErroContrato("Proprietário não encontrado.", 404);
			if (regra.imoveis.some((id) => !proprietario.imoveis.some((imovel) => imovel.id === id)))
				throw new ErroContrato("Selecione apenas imóveis vinculados ao proprietário.");
		}
		await repositorio.gravarRegrasProprios(conexao.banco, regras, usuario.id);
		return carregarProprios(conexao.banco);
	});
}
