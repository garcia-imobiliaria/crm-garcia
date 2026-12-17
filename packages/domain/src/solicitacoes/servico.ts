// Pedidos de edição e de exclusão de imóveis: o corretor propõe, a gestão aprova ou recusa.
import { podeVer } from "../acesso/acessoImoveis";
import { EQUIPE, exigirPerfil, GESTAO } from "../acesso/perfis";
import * as armazenamento from "../armazenamento/servico";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";
import { campoDe } from "../comum/registro";
import * as alterar from "../imoveis/alterarImovel";
import { buscarCaracteristicas } from "../imoveis/caracteristicas";
import * as complementosImovel from "../imoveis/complementosImovel";
import { excluirNaTransacao } from "../imoveis/exclusao";
import * as imoveisRepositorio from "../imoveis/repositorio";
import { validarDadosImovel } from "../imoveis/validacaoImovel";

import * as repositorio from "./repositorio";

import type { Conexao } from "../comum/conexao";
import type { DadosImovel, Imovel, Usuario } from "../comum/tipos";

import type { FiltroPedidos, StatusPedido } from "./repositorio";

/** Desfecho de um pedido de edição: registrado (`pendente`) ou recusado com o status HTTP. */
export type ResultadoPedido =
	| { status: number; mensagem: string; erros?: string[] }
	| { pendente: true; solicitacao_id: string; mensagem: string; status?: undefined };

/** Situações aceitas no filtro das listas. */
const FILTROS_STATUS = ["pendente", "aprovada", "negada", "todos"] as const;

/**
 * Título que o pedido guarda, para o histórico sobreviver à exclusão do imóvel.
 *
 * @param imovel - Imóvel do pedido.
 *
 * @returns O título, ou o tipo com o código de referência.
 */
const tituloDe = (imovel: Pick<Imovel, "titulo" | "tipo_imovel" | "codigo_referencia">) =>
	imovel.titulo || `${imovel.tipo_imovel} cód. ${imovel.codigo_referencia}`;

/**
 * Lê os filtros de uma lista de pedidos.
 *
 * @param usuario - Quem consulta; o corretor só vê os próprios pedidos.
 * @param consulta - Parâmetros `status` (padrão `pendente`) e `page` (padrão 1).
 *
 * @returns O recorte da lista.
 */
function filtroDaLista(usuario: Usuario, consulta: Record<string, unknown>): FiltroPedidos {
	const { status = "pendente", page = "1" } = consulta;
	const filtroStatus = FILTROS_STATUS.find((opcao) => opcao === status);
	const pagina = typeof page === "string" && /^\d{1,7}$/.test(page) ? Number(page) : 0;
	if (!filtroStatus || pagina < 1 || pagina > 1_000_000)
		throw new ErroDominio("Filtros inválidos.");
	return {
		status: filtroStatus === "todos" ? undefined : filtroStatus,
		solicitadoPor: usuario.perfil === "corretor" ? usuario.id : undefined,
		pagina,
	};
}

/**
 * Resposta paginada de uma lista de pedidos.
 *
 * @param pagina - Página pedida.
 * @param resultado - Total do recorte e pedidos da página.
 * @param resultado.total - Total do recorte.
 * @param resultado.dados - Pedidos da página.
 *
 * @returns Os pedidos, o total, a página e o total de páginas.
 */
function paginado<T>(pagina: number, resultado: { total: number; dados: T[] }) {
	return {
		dados: resultado.dados,
		total: resultado.total,
		page: pagina,
		total_paginas: Math.ceil(resultado.total / repositorio.POR_PAGINA),
	};
}

/**
 * Lê a decisão de uma revisão.
 *
 * @param decisao - `aprovar` ou `negar`.
 * @param mensagem - Mensagem quando a decisão não vale.
 *
 * @returns A situação que o pedido passa a ter.
 */
function statusDaDecisao(decisao: unknown, mensagem: string): StatusPedido {
	if (decisao === "aprovar") return "aprovada";
	if (decisao === "negar") return "negada";
	throw new ErroDominio(mensagem);
}

/**
 * Registra uma proposta de alteração para aprovação da gestão.
 *
 * @param conexao - Transação em curso, com o imóvel travado.
 * @param atual - Imóvel como está gravado.
 * @param dados - Alterações propostas, já validadas.
 * @param usuario - Corretor que propõe a alteração.
 *
 * @returns O pedido registrado (`pendente`) ou o erro com seu status HTTP.
 */
export async function solicitarEdicao(
	conexao: Conexao,
	atual: Imovel,
	dados: DadosImovel,
	usuario: Usuario,
): Promise<ResultadoPedido> {
	const { dados_complementares } = dados;
	if (
		"visivel_corretores" in dados ||
		"publicado_site" in dados ||
		"publicar_portais" in dados ||
		"mostrar_valor_site" in dados
	)
		return {
			status: 403,
			mensagem: "A visibilidade só pode ser definida pelo criador ou pela gestão.",
		};
	if (
		"proprietarios" in dados ||
		(dados_complementares &&
			complementosImovel.PRIVADOS.some((campo) => campo in dados_complementares))
	)
		return {
			status: 403,
			mensagem: "Dados operacionais privados só podem ser alterados pelo criador ou pela gestão.",
		};
	const { erros, anteriores } = await alterar.validar(conexao, atual, dados, usuario);
	if (erros.length) return { status: 400, erros, mensagem: erros.join(" ") };
	if (await repositorio.edicaoPendente(conexao.banco, atual.id, usuario.id))
		return { status: 409, mensagem: "Você já tem uma alteração pendente para este imóvel." };
	const base = Object.fromEntries(
		Object.keys(dados).map((coluna) => [
			coluna,
			coluna === "caracteristicas" ? anteriores
			: coluna === "dados_complementares" ?
				Object.fromEntries(
					Object.keys(dados_complementares ?? {}).map((campo) => [
						campo,
						campoDe(atual.dados_complementares, campo) ?? null,
					]),
				)
			:	campoDe(atual, coluna),
		]),
	);
	const id = await repositorio.inserirEdicao(conexao.banco, {
		imovel_id: atual.id,
		titulo_imovel: tituloDe(atual),
		solicitado_por: usuario.id,
		alteracoes: dados,
		base,
	});
	return {
		pendente: true,
		solicitacao_id: id,
		mensagem: "Alterações enviadas para aprovação. O cadastro ainda não foi modificado.",
	};
}

/**
 * Pedidos de edição de uma página; o corretor só vê os próprios.
 *
 * @param usuario - Quem consulta.
 * @param consulta - Parâmetros `status` e `page`.
 *
 * @returns Os pedidos, o total, a página e o total de páginas.
 */
export async function listarEdicoes(usuario: Usuario, consulta: Record<string, unknown>) {
	exigirPerfil(usuario, ...EQUIPE);
	const filtro = filtroDaLista(usuario, consulta);
	return paginado(filtro.pagina, await repositorio.listarEdicoes(conexaoPadrao().banco, filtro));
}

/**
 * Compara um valor de base com o atual; listas valem como conjuntos.
 *
 * @param primeiro - Valor guardado no pedido.
 * @param segundo - Valor atual.
 *
 * @returns `true` quando são iguais.
 */
function igual(primeiro: unknown, segundo: unknown) {
	const normal = (valor: unknown): unknown => (Array.isArray(valor) ? valor.toSorted() : valor);
	return JSON.stringify(normal(primeiro)) === JSON.stringify(normal(segundo));
}

/**
 * Aprova ou recusa um pedido de edição. A aprovação é recusada se o imóvel mudou desde o pedido,
 * para não sobrescrever o que outra pessoa gravou.
 *
 * @param usuario - Quem revisa (gestão).
 * @param id - Id do pedido.
 * @param decisao - `aprovar` ou `negar`.
 *
 * @returns A situação final do pedido.
 */
export async function revisarEdicao(usuario: Usuario, id: string, decisao: unknown) {
	exigirPerfil(usuario, ...GESTAO);
	const status = statusDaDecisao(decisao, "Decisão inválida.");
	return emTransacao(async (conexao) => {
		const { banco } = conexao;
		const inicial = await repositorio.imovelDaEdicao(banco, id);
		if (!inicial) throw new ErroDominio("Pedido não encontrado.", 404);
		// Mesma ordem de travas da edição direta: imóvel, depois pedido.
		const atual =
			inicial.imovel_id ?
				await imoveisRepositorio.buscarImovel(banco, inicial.imovel_id, true)
			:	undefined;
		const pedido = await repositorio.travarEdicao(banco, id);
		if (pedido?.status !== "pendente") throw new ErroDominio("Este pedido já foi resolvido.", 409);
		if (status === "aprovada") {
			if (!atual) throw new ErroDominio("O imóvel foi excluído. Recuse este pedido.", 409);
			const caracteristicas = (await buscarCaracteristicas(banco, atual.id)).map(
				(caracteristica) => caracteristica.codigo,
			);
			const mudou = Object.entries(pedido.base).some(
				([campo, valor]) =>
					!igual(
						valor,
						campo === "caracteristicas" ? caracteristicas
						: campo === "dados_complementares" ?
							Object.fromEntries(
								Object.keys(valor as object).map((chave) => [
									chave,
									campoDe(atual.dados_complementares, chave) ?? null,
								]),
							)
						:	campoDe(atual, campo),
					),
			);
			if (mudou)
				throw new ErroDominio(
					"Os campos foram alterados após o pedido. Recuse e solicite uma nova proposta para evitar sobrescrever dados.",
					409,
				);
			const validado = validarDadosImovel(pedido.alteracoes, true);
			if (validado.erros.length) throw new ErroDominio(validado.erros.join(" "));
			const aplicado = await alterar.aplicar(conexao, atual, validado.dados, usuario);
			if (aplicado.status) throw new ErroDominio(aplicado.mensagem, aplicado.status);
		}
		await repositorio.resolverEdicao(banco, id, status, usuario.id);
		return { status };
	});
}

/**
 * Pede à gestão a exclusão de um imóvel visível ao usuário.
 *
 * @param usuario - Quem pede.
 * @param imovelId - Id do imóvel.
 * @param entrada - Corpo com o `motivo` opcional (até 2.000 caracteres).
 *
 * @returns O pedido registrado.
 */
export async function solicitarExclusao(usuario: Usuario, imovelId: string, entrada: unknown) {
	exigirPerfil(usuario, "corretor");
	const motivo =
		typeof entrada === "object" && entrada !== null && "motivo" in entrada ?
			entrada.motivo
		:	undefined;
	if (motivo !== undefined && (typeof motivo !== "string" || motivo.length > 2000))
		throw new ErroDominio("Motivo deve ser um texto de até 2.000 caracteres.");
	return emTransacao(async ({ banco }) => {
		const imovel = await repositorio.travarImovel(banco, imovelId);
		if (!imovel || !podeVer(usuario, imovel)) throw new ErroDominio("Imóvel não encontrado.", 404);
		if (await repositorio.exclusaoPendente(banco, imovel.id))
			throw new ErroDominio("Este imóvel já possui uma solicitação pendente.", 409);
		return repositorio.inserirExclusao(banco, {
			imovel_id: imovel.id,
			codigo_referencia: imovel.codigo_referencia,
			titulo_imovel: tituloDe(imovel),
			solicitado_por: usuario.id,
			motivo: motivo?.trim() || null,
		});
	});
}

/**
 * Pedidos de exclusão de uma página; o corretor só vê os próprios.
 *
 * @param usuario - Quem consulta.
 * @param consulta - Parâmetros `status` e `page`.
 *
 * @returns Os pedidos, o total, a página e o total de páginas.
 */
export async function listarExclusoes(usuario: Usuario, consulta: Record<string, unknown>) {
	exigirPerfil(usuario, ...EQUIPE);
	const filtro = filtroDaLista(usuario, consulta);
	return paginado(filtro.pagina, await repositorio.listarExclusoes(conexaoPadrao().banco, filtro));
}

/**
 * Aprova (excluindo o imóvel) ou recusa um pedido de exclusão.
 *
 * @param usuario - Quem revisa (gestão).
 * @param id - Id do pedido.
 * @param decisao - `aprovar` ou `negar`.
 *
 * @returns A situação final do pedido.
 */
export async function revisarExclusao(usuario: Usuario, id: string, decisao: unknown) {
	exigirPerfil(usuario, ...GESTAO);
	const status = statusDaDecisao(decisao, "Decisão deve ser aprovar ou negar.");
	const { resultado, objetos } = await emTransacao(async ({ banco }) => {
		const inicial = await repositorio.imovelDaExclusao(banco, id);
		if (!inicial) throw new ErroDominio("Solicitação não encontrada.", 404);
		// Mesma ordem de travas da exclusão direta: imóvel, depois pedido.
		if (inicial.imovel_id) await repositorio.travarImovel(banco, inicial.imovel_id);
		const pedido = await repositorio.travarExclusao(banco, id);
		if (pedido?.status !== "pendente" || !pedido.imovel_id)
			throw new ErroDominio("Esta solicitação já foi resolvida.", 409);
		if (status === "negada") {
			await repositorio.resolverExclusao(banco, id, status, usuario.id);
			return { resultado: { status }, objetos: [] };
		}
		// Aprovar é excluir o imóvel, o que aprova este e qualquer outro pedido pendente dele. Os
		// pedidos guardam o histórico.
		const objetos = await excluirNaTransacao(banco, pedido.imovel_id, usuario.id);
		return { resultado: { status }, objetos };
	});
	await armazenamento.soltarELimpar(objetos);
	return resultado;
}
