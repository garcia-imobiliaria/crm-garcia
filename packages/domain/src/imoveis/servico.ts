// Operações dos imóveis: cadastro, lista, ficha, edição (direta ou por pedido) e exclusão.
import { randomBytes } from "node:crypto";

import * as acesso from "../acesso/acessoImoveis";
import { EQUIPE, exigirPerfil, GESTAO } from "../acesso/perfis";
import * as armazenamento from "../armazenamento/servico";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";
import * as contatosRepositorio from "../contatos/repositorio";
import * as solicitacoesRepositorio from "../solicitacoes/repositorio";
import * as solicitacoes from "../solicitacoes/servico";

import * as alterarImovel from "./alterarImovel";
import {
	buscarCaracteristicas,
	grupoTipo,
	salvarCaracteristicas,
	TIPOS_BASE,
	validarCaracteristicas,
} from "./caracteristicas";
import * as complementosImovel from "./complementosImovel";
import * as contatosVinculados from "./contatosVinculados";
import { garantirExcluivel } from "./exclusao";
import * as fichaCompleta from "./fichaCompleta";
import { construirFiltros } from "./filtrosImoveis";
import * as repositorio from "./repositorio";
import { validarDadosImovel, validarValoresFinalidade } from "./validacaoImovel";

import type { DadosImovel, Usuario } from "../comum/tipos";

/**
 * Recusa com a lista de problemas que o formulário mostra.
 *
 * @param erros - Uma mensagem por problema.
 *
 * @returns O erro de domínio (400).
 */
const invalido = (erros: string[]) => new ErroDominio(erros.join(" "), 400, { erros });

/**
 * Valida e normaliza o corpo do cadastro (completo) ou da edição (parcial).
 *
 * @param entrada - Corpo recebido.
 * @param parcial - Edição: só os campos enviados.
 *
 * @returns Os dados normalizados.
 */
function validarEntrada(entrada: unknown, parcial: boolean): DadosImovel {
	const { dados, erros } = validarDadosImovel(entrada, parcial);
	if (!parcial)
		erros.push(
			...validarValoresFinalidade(dados),
			...complementosImovel.enderecoObrigatorio(dados),
		);
	if (dados.destaque === true)
		erros.push("Destaque indisponível: a cota do integrador ainda não foi conectada.");
	if (erros.length) throw invalido(erros);
	return dados;
}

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

/**
 * Opções dos seletores dos formulários: contatos e imóveis acessíveis e os responsáveis ativos.
 * A cota de destaque ainda não existe (o integrador não está conectado).
 *
 * @param usuario - Quem preenche o formulário.
 *
 * @returns Contatos, usuários, imóveis e a cota de destaque.
 */
export async function opcoesCadastro(usuario: Usuario) {
	exigirPerfil(usuario, ...EQUIPE);
	const { banco } = conexaoPadrao();
	const [contatos, usuarios, imoveis] = await Promise.all([
		contatosRepositorio.contatosParaFormulario(banco, usuario),
		repositorio.responsaveisAtivos(banco),
		repositorio.imoveisParaFormulario(banco, usuario),
	]);
	return { contatos, usuarios, imoveis, cota_destaque: null };
}

/**
 * Cadastra um imóvel com fotos, características e proprietários; o autor passa a ser o
 * responsável.
 *
 * @param usuario - Quem cadastra.
 * @param entrada - Corpo do formulário.
 *
 * @returns O imóvel gravado, com os códigos das características.
 */
export async function criarImovel(usuario: Usuario, entrada: unknown) {
	exigirPerfil(usuario, ...EQUIPE);
	const {
		fotos = [],
		caracteristicas = [],
		proprietarios,
		...dados
	} = validarEntrada(entrada, false);
	return emTransacao(async ({ banco, executor }) => {
		const erros = [
			...(await validarCaracteristicas(banco, caracteristicas, dados)),
			...(await complementosImovel.validarVinculos(banco, dados.dados_complementares)),
			...(await contatosVinculados.validar(
				banco,
				{ proprietarios, dados_complementares: dados.dados_complementares },
				usuario,
			)),
		];
		if (erros.length) throw invalido(erros);
		const criado = await repositorio.inserirImovel(executor, {
			...dados,
			meta_descricao_site: complementosImovel.metaDescricao(dados),
			codigo_referencia: `IMV-${randomBytes(8).toString("hex").toUpperCase()}`,
			criado_por: usuario.id,
			ativo: dados.status !== "inativo",
		});
		await repositorio.inserirFotos(banco, criado.id, fotos);
		await salvarCaracteristicas(banco, criado.id, caracteristicas);
		await contatosVinculados.salvarProprietarios(banco, criado.id, proprietarios);
		return { ...criado, caracteristicas };
	});
}

/**
 * Lista paginada e filtrada dos imóveis que o usuário pode ver. O marketing não filtra por
 * localização exata.
 *
 * @param usuario - Quem consulta.
 * @param consulta - Filtros da URL.
 *
 * @returns Os imóveis apresentados ao perfil, a paginação e a contagem com e sem localização.
 */
export async function listarImoveis(usuario: Usuario, consulta: Record<string, unknown>) {
	const filtros = construirFiltros(consulta, usuario.perfil !== "marketing");
	const where = acesso.filtrarConsulta(filtros.where, filtros.valores, usuario);
	if (filtros.erros.length) throw invalido(filtros.erros);
	const { banco, executor } = conexaoPadrao();
	const encontrados = await repositorio.codigosNoCatalogo(banco, filtros.caracteristicas);
	if (encontrados.length !== filtros.caracteristicas.length)
		throw invalido(["Característica não encontrada no catálogo."]);
	const { total, comLocalizacao, imoveis } = await repositorio.listarImoveis(
		executor,
		{ where, valores: filtros.valores, localizado: filtros.localizado },
		{ limite: filtros.limit, deslocamento: (filtros.page - 1) * filtros.limit },
	);
	return {
		dados: imoveis.map((imovel) => acesso.apresentar(imovel, usuario)),
		page: filtros.page,
		limit: filtros.limit,
		total,
		total_paginas: Math.ceil(total / filtros.limit),
		localizacao: { com: comLocalizacao, sem: total - comLocalizacao },
	};
}

/**
 * Ficha completa do imóvel: fotos, características, histórico, proprietários visíveis,
 * fechamentos, qualidade e comparações, apresentada ao perfil.
 *
 * @param usuario - Quem consulta.
 * @param id - Id do imóvel.
 *
 * @returns A ficha.
 */
export async function fichaDoImovel(usuario: Usuario, id: string) {
	const conexao = conexaoPadrao();
	const { banco } = conexao;
	const imovel = await repositorio.buscarImovel(banco, id);
	if (!imovel || !acesso.podeVer(usuario, imovel))
		throw new ErroDominio("Imóvel não encontrado.", 404);
	const [fotos, caracteristicas, historico, proprietarios] = await Promise.all([
		repositorio.fotosDoImovel(banco, id),
		buscarCaracteristicas(banco, id),
		repositorio.historicoDoImovel(banco, id),
		acesso.gestao(usuario) || imovel.criado_por === usuario.id ?
			repositorio.proprietariosVisiveis(banco, usuario, id)
		:	[],
	]);
	const codigos = caracteristicas.map((caracteristica) => caracteristica.codigo);
	const ficha: fichaCompleta.FichaImovel = { ...imovel, historico, proprietarios };
	await fichaCompleta.completar(conexao, ficha, usuario, fotos, codigos);
	return acesso.apresentar(
		{ ...ficha, fotos, caracteristicas: codigos, caracteristicas_detalhes: caracteristicas },
		usuario,
	);
}

/**
 * Edita o imóvel. O corretor que não o criou não edita direto: a alteração vira um pedido para
 * a gestão aprovar.
 *
 * @param usuario - Quem edita.
 * @param id - Id do imóvel.
 * @param entrada - Campos alterados.
 *
 * @returns O imóvel atualizado, ou o pedido registrado (`pendente`).
 */
export async function atualizarImovel(usuario: Usuario, id: string, entrada: unknown) {
	exigirPerfil(usuario, ...EQUIPE);
	const dados = validarEntrada(entrada, true);
	return emTransacao(async (conexao) => {
		const atual = await repositorio.buscarImovel(conexao.banco, id, true);
		if (!atual || !acesso.podeVer(usuario, atual))
			throw new ErroDominio("Imóvel não encontrado.", 404);
		const resultado =
			usuario.perfil === "corretor" && atual.criado_por !== usuario.id ?
				await solicitacoes.solicitarEdicao(conexao, atual, dados, usuario)
			:	await alterarImovel.aplicar(conexao, atual, dados, usuario);
		if (resultado.status)
			throw new ErroDominio(resultado.mensagem, resultado.status, { erros: resultado.erros });
		return resultado;
	});
}

/**
 * Exclui o imóvel e aprova os pedidos de exclusão pendentes dele. O histórico dos pedidos fica.
 *
 * @param usuario - Quem exclui (gestão).
 * @param id - Id do imóvel.
 */
export async function removerImovel(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...GESTAO);
	const objetos = await emTransacao(async ({ banco }) => {
		if (!(await repositorio.buscarImovel(banco, id, true)))
			throw new ErroDominio("Imóvel não encontrado.", 404);
		await garantirExcluivel(banco, id);
		await solicitacoesRepositorio.aprovarExclusoesPendentes(banco, id, usuario.id);
		return repositorio.excluirImovel(banco, id);
	});
	await armazenamento.soltarELimpar(objetos);
}
