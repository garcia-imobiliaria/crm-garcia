// Pedidos de edição e de exclusão de imóveis: o corretor propõe, a gestão aprova ou recusa.
import { PROPERTY_CHANGED_MESSAGE, REFUSAL_REASON_MAX, reviewInput, seenInput } from "@crm/shared";

import { podeVer } from "../acesso/acessoImoveis";
import { EQUIPE, exigirPerfil, GESTAO } from "../acesso/perfis";
import * as armazenamento from "../armazenamento/servico";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";
import { contratoVisivelDoImovel } from "../contratos/servico";
import * as alterar from "../imoveis/alterarImovel";
import * as complementosImovel from "../imoveis/complementosImovel";
import { excluirNaTransacao } from "../imoveis/exclusao";
import * as imoveisRepositorio from "../imoveis/repositorio";
import { validarDadosImovel } from "../imoveis/validacaoImovel";

import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";
import type { RequestCounts } from "@crm/shared";

import type { Conexao } from "../comum/conexao";
import type { DadosImovel, Imovel, Usuario } from "../comum/tipos";

import type { Decisao, FiltroPedidos, TipoPedido } from "./repositorio";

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
 * Lê a decisão de uma revisão. Recusar exige o motivo, que quem pediu vai ler.
 *
 * @param entrada - Corpo com `decisao` (`aprovar` ou `negar`) e, na recusa, `motivo`.
 *
 * @returns A decisão como fica gravada.
 */
function lerDecisao(entrada: unknown): Decisao {
	const lida = reviewInput.safeParse(entrada);
	if (lida.success)
		return lida.data.decisao === "aprovar" ?
				{ status: "aprovada" }
			:	{ status: "negada", motivo: lida.data.motivo };
	const semMotivo =
		typeof entrada === "object" &&
		entrada !== null &&
		"decisao" in entrada &&
		entrada.decisao === "negar";
	throw new ErroDominio(
		semMotivo ?
			`Informe o motivo da recusa, com até ${REFUSAL_REASON_MAX.toLocaleString("pt-BR")} caracteres.`
		:	"Decisão deve ser aprovar ou negar.",
	);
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
	const base = alterar.retratoAntes(atual, dados, anteriores);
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
 * Aprova ou recusa um pedido de edição. A aprovação é recusada se o imóvel mudou desde o pedido,
 * para não sobrescrever o que outra pessoa gravou.
 *
 * @param usuario - Quem revisa (gestão).
 * @param id - Id do pedido.
 * @param entrada - Corpo com `decisao` (`aprovar` ou `negar`) e, na recusa, `motivo`.
 *
 * @returns A situação final do pedido.
 */
export async function revisarEdicao(usuario: Usuario, id: string, entrada: unknown) {
	exigirPerfil(usuario, ...GESTAO);
	const decisao = lerDecisao(entrada);
	const { status } = decisao;
	return emTransacao(async (conexao) => {
		const { banco } = conexao;
		const inicial = await repositorio.imovelDaEdicao(banco, id);
		if (!inicial) throw new ErroDominio("Solicitação não encontrada.", 404);
		// Mesma ordem de travas da edição direta: imóvel, depois pedido.
		const atual =
			inicial.imovel_id ?
				await imoveisRepositorio.buscarImovel(banco, inicial.imovel_id, true)
			:	undefined;
		const pedido = await repositorio.travarEdicao(banco, id);
		if (pedido?.status !== "pendente")
			throw new ErroDominio("Esta solicitação já foi resolvida.", 409);
		if (status === "aprovada") {
			if (!atual) throw new ErroDominio("O imóvel foi excluído. Recuse esta solicitação.", 409);
			const mudou = await alterar.mudouDesde(conexao, atual, pedido.base);
			if (mudou) throw new ErroDominio(PROPERTY_CHANGED_MESSAGE, 409);
			const validado = validarDadosImovel(pedido.alteracoes, true);
			if (validado.erros.length) throw new ErroDominio(validado.erros.join(" "));
			await alterar.editarNaTransacao(conexao, atual, validado.dados, usuario);
		}
		await repositorio.resolverEdicao(banco, id, decisao, usuario.id);
		return { status };
	});
}

/**
 * Pede à gestão a exclusão de um imóvel visível ao usuário. Um imóvel com contrato, mesmo excluído,
 * não pode sair do cadastro: o pedido é recusado na hora, e o contrato só é citado a quem o vê.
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
	return emTransacao(async (conexao) => {
		const { banco } = conexao;
		const imovel = await repositorio.travarImovel(banco, imovelId);
		if (!imovel || !podeVer(usuario, imovel)) throw new ErroDominio("Imóvel não encontrado.", 404);
		if (await imoveisRepositorio.possuiContrato(banco, imovel.id)) {
			const contrato = await contratoVisivelDoImovel(conexao, usuario, imovel.id);
			if (!contrato)
				throw new ErroDominio("Este imóvel não pode ser excluído. Procure a gestão.", 409);
			throw new ErroDominio(
				`Este imóvel tem o contrato “${contrato.titulo}” e não pode ser excluído.`,
				409,
				{ contratoExistente: { id: contrato.id, titulo: contrato.titulo } },
			);
		}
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
 * @param entrada - Corpo com `decisao` (`aprovar` ou `negar`) e, na recusa, `motivo`.
 *
 * @returns A situação final do pedido.
 */
export async function revisarExclusao(usuario: Usuario, id: string, entrada: unknown) {
	exigirPerfil(usuario, ...GESTAO);
	const decisao = lerDecisao(entrada);
	const { status } = decisao;
	const { resultado, objetos } = await emTransacao(async ({ banco }) => {
		const inicial = await repositorio.imovelDaExclusao(banco, id);
		if (!inicial) throw new ErroDominio("Solicitação não encontrada.", 404);
		// Mesma ordem de travas da exclusão direta: imóvel, depois pedido.
		if (inicial.imovel_id) await repositorio.travarImovel(banco, inicial.imovel_id);
		const pedido = await repositorio.travarExclusao(banco, id);
		if (pedido?.status !== "pendente" || !pedido.imovel_id)
			throw new ErroDominio("Esta solicitação já foi resolvida.", 409);
		if (status === "negada") {
			await repositorio.resolverExclusao(banco, id, decisao, usuario.id);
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

/**
 * Números do menu de solicitações: a gestão conta o que toda a equipe espera; o corretor, os
 * próprios pedidos e as decisões que ainda não viu.
 *
 * @param usuario - Quem consulta.
 *
 * @returns Pendentes e novas, por tipo de pedido.
 */
export async function contagens(usuario: Usuario): Promise<RequestCounts> {
	exigirPerfil(usuario, ...EQUIPE);
	const { banco } = conexaoPadrao();
	const autor = usuario.perfil === "corretor" ? usuario.id : undefined;
	const [edicao, exclusao] = await Promise.all([
		repositorio.contar(banco, "edicao", autor),
		repositorio.contar(banco, "exclusao", autor),
	]);
	return { edicao, exclusao };
}

/**
 * Marca como vistas as decisões que o corretor tem na tela.
 *
 * @param usuario - Corretor que abriu a lista.
 * @param tipo - Tipo de pedido.
 * @param entrada - Corpo com os `ids` da página.
 *
 * @returns Quantas decisões passaram a vistas.
 */
export async function marcarVistas(usuario: Usuario, tipo: TipoPedido, entrada: unknown) {
	exigirPerfil(usuario, "corretor");
	const lida = seenInput.safeParse(entrada);
	if (!lida.success) throw new ErroDominio("Informe de 1 a 100 solicitações.");
	return {
		vistas: await repositorio.marcarVistas(conexaoPadrao().banco, tipo, lida.data.ids, usuario.id),
	};
}

/**
 * O que já espera decisão num imóvel e faria um novo pedido do corretor ser recusado: a alteração
 * que ele mesmo propôs e a exclusão pedida por qualquer um.
 *
 * @param banco - Conexão ou transação.
 * @param usuario - Quem consulta.
 * @param imovelId - Id do imóvel.
 *
 * @returns As duas situações, ou `undefined` para quem não faz pedidos.
 */
export async function pendentesDoImovel(banco: Banco, usuario: Usuario, imovelId: string) {
	if (usuario.perfil !== "corretor") return undefined;
	const [edicao, exclusao] = await Promise.all([
		repositorio.edicaoPendente(banco, imovelId, usuario.id),
		repositorio.exclusaoPendente(banco, imovelId),
	]);
	return { edicao, exclusao };
}
