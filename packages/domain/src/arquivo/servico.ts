// Fechamentos e reaberturas: o Arquivo guarda o imóvel como estava em cada venda ou locação, e um
// registro pode voltar ao estoque como cadastro novo.
import { randomBytes } from "node:crypto";

import { gestao, podeVer } from "../acesso/acessoImoveis";
import { COLUNAS_IMOVEL } from "../comum/colunas";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";
import { campoDe } from "../comum/registro";
import { unico } from "../comum/unico";
import { salvarCaracteristicas, validarCaracteristicas } from "../imoveis/caracteristicas";
import * as complementosImovel from "../imoveis/complementosImovel";
import * as contatosVinculados from "../imoveis/contatosVinculados";
import { construirFiltros } from "../imoveis/filtrosImoveis";
import { CAMPOS, validarDadosImovel, validarValoresFinalidade } from "../imoveis/validacaoImovel";

import * as arquivoSnapshot from "./arquivoSnapshot";
import * as repositorio from "./repositorio";

import type { Executor, Imovel, Usuario } from "../comum/tipos";

/** Maior valor que as colunas `numeric(14,2)` guardam. */
const VALOR_MAXIMO = 999999999999.99;

/** Campos do imóvel que o fechamento não copia: dados privados e publicação. */
const FORA_DO_FECHAMENTO = new Set([
	"dados_complementares",
	"publicado_site",
	"publicar_portais",
	"destaque",
	"visivel_corretores",
]);

/** Fechamento validado. */
interface Fechamento {
	modalidade: "venda" | "aluguel";
	data_evento: string;
	valor: number;
	atualizado_em: string;
	comissao: number | null;
}

/**
 * Corpo da requisição como registro.
 *
 * @param entrada - Corpo recebido.
 *
 * @returns Os campos, ou um registro vazio.
 */
const corpoDe = (entrada: unknown): Record<string, unknown> =>
	typeof entrada === "object" && entrada !== null ? { ...entrada } : {};

/**
 * Se o número tem no máximo duas casas decimais, com a tolerância do ponto flutuante.
 *
 * @param numero - Valor informado.
 * @param tolerancia - Diferença aceita, em centavos.
 *
 * @returns `true` para valores em centavos inteiros.
 */
const emCentavos = (numero: number, tolerancia: number) =>
	Math.abs(numero * 100 - Math.round(numero * 100)) <= tolerancia;

/**
 * Se o texto é uma data de calendário válida no formato `AAAA-MM-DD`.
 *
 * @param texto - Valor recebido.
 *
 * @returns `true` para datas que existem (recusa 30 de fevereiro).
 */
const dataValida = (texto: unknown): texto is string =>
	typeof texto === "string" &&
	/^\d{4}-\d{2}-\d{2}$/.test(texto) &&
	Number.isFinite(Date.parse(texto)) &&
	new Date(texto).toISOString().slice(0, 10) === texto;

/**
 * Valida o corpo de um fechamento: modalidade, data não futura, valor positivo em centavos e a
 * versão do imóvel que a pessoa viu.
 *
 * @param entrada - Corpo recebido.
 *
 * @returns O fechamento validado.
 */
function validarFechamento(entrada: unknown): Fechamento {
	const { modalidade, data_evento, valor, atualizado_em, comissao } = corpoDe(entrada);
	if (
		comissao != null &&
		(typeof comissao !== "number" ||
			!Number.isFinite(comissao) ||
			comissao < 0 ||
			comissao > VALOR_MAXIMO ||
			!emCentavos(comissao, 0.001))
	)
		throw new ErroDominio("Comissão inválida.");
	const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
		new Date(),
	);
	if (
		(modalidade !== "venda" && modalidade !== "aluguel") ||
		!dataValida(data_evento) ||
		data_evento > hoje ||
		typeof valor !== "number" ||
		!Number.isFinite(valor) ||
		valor <= 0 ||
		valor > VALOR_MAXIMO ||
		!emCentavos(valor, 0.01) ||
		typeof atualizado_em !== "string" ||
		!Number.isFinite(Date.parse(atualizado_em))
	)
		throw new ErroDominio(
			"Informe modalidade, data não futura, valor positivo com até duas casas decimais e a versão atual do imóvel.",
		);
	return { modalidade, data_evento, valor, atualizado_em, comissao: comissao ?? null };
}

/**
 * Imóvel travado até o fim da transação, com todas as colunas.
 *
 * @param executor - Transação em curso.
 * @param id - Id do imóvel.
 *
 * @returns O imóvel, ou `undefined`.
 */
async function travarImovel(executor: Executor, id: string) {
	const { rows } = await executor.query<Imovel>(
		`SELECT ${COLUNAS_IMOVEL} FROM imoveis WHERE id=$1 FOR UPDATE`,
		[id],
	);
	return rows[0];
}

/**
 * Registra a venda ou locação no Arquivo, marca o imóvel e o tira do site e dos portais. O Arquivo
 * guarda uma cópia independente: o preço efetivo não sobrescreve o anunciado, e dados privados,
 * vínculos pessoais e publicação não são copiados.
 *
 * @param usuario - Quem registra (gestão).
 * @param imovelId - Id do imóvel.
 * @param entrada - Modalidade, data, valor, comissão e a versão do imóvel.
 *
 * @returns O id do evento e o novo status do imóvel.
 */
export async function registrarFechamento(usuario: Usuario, imovelId: string, entrada: unknown) {
	const fechamento = validarFechamento(entrada);
	return emTransacao(async ({ banco, executor }) => {
		const imovel = await travarImovel(executor, imovelId);
		if (!imovel) throw new ErroDominio("Imóvel não encontrado.", 404);
		if (!["disponivel", "reservado"].includes(imovel.status) || imovel.ativo === false)
			throw new ErroDominio(
				"O imóvel precisa estar disponível ou em negociação para registrar um novo fechamento.",
				409,
			);
		if (imovel.atualizado_em.getTime() !== Date.parse(fechamento.atualizado_em))
			throw new ErroDominio(
				"O cadastro mudou. Atualize a página e confira os dados antes de fechar.",
				409,
			);
		if (!imovel.finalidade.split("_").includes(fechamento.modalidade))
			throw new ErroDominio("Esta modalidade não está habilitada no imóvel.");
		const status = fechamento.modalidade === "venda" ? "vendido" : "alugado";
		const dados: Record<string, unknown> = Object.fromEntries(
			CAMPOS.filter((campo) => campo in imovel && !FORA_DO_FECHAMENTO.has(campo)).map((campo) => [
				campo,
				campoDe(imovel, campo),
			]),
		);
		dados.dados_complementares = Object.fromEntries(
			["area_construida", "uso"]
				.filter((campo) => campoDe(imovel.dados_complementares, campo) != null)
				.map((campo) => [campo, campoDe(imovel.dados_complementares, campo)]),
		);
		const codigos = await repositorio.codigosCaracteristicas(banco, imovel.id);
		dados.caracteristicas = codigos;
		dados.caracteristicas_detalhes = await arquivoSnapshot.caracteristicas(executor, codigos);
		dados.fotos = await repositorio.fotosDoImovel(banco, imovel.id);
		dados.status = status;
		dados.finalidade = fechamento.modalidade;
		for (const finalidade of ["venda", "aluguel", "temporada"])
			dados[`valor_${finalidade}`] = finalidade === fechamento.modalidade ? fechamento.valor : null;
		const eventoId = await repositorio.inserirFechamento(banco, {
			imovel_id: imovel.id,
			dados,
			data_evento: fechamento.data_evento,
			criado_por: usuario.id,
			comissao: fechamento.comissao === null ? null : String(fechamento.comissao),
		});
		await repositorio.encerrarImovel(banco, imovel.id, status);
		return { evento_id: eventoId, status_imovel: status };
	});
}

/**
 * Reabre um registro do Arquivo. Com imóvel vinculado, devolve esse imóvel ao estoque; sem, cria
 * um cadastro novo com os dados revisados enviados (fotos do registro quando não vierem outras).
 *
 * @param usuario - Gestão ou o autor do registro.
 * @param eventoId - Id do evento do Arquivo.
 * @param entrada - Corpo com `dados` revisados, só quando não há imóvel vinculado.
 *
 * @returns O id do imóvel reaberto.
 */
export async function reabrir(usuario: Usuario, eventoId: string, entrada: unknown) {
	const revisados = corpoDe(entrada).dados;
	return emTransacao(async ({ banco, executor }) => {
		const evento = await repositorio.travarEvento(banco, eventoId);
		if (!evento || (!gestao(usuario) && evento.criado_por !== usuario.id))
			throw new ErroDominio("Registro não encontrado.", 404);
		const vinculado = evento.reaberto_imovel_id || evento.imovel_id;
		if (vinculado) {
			const imovel = await travarImovel(executor, vinculado);
			if (!imovel || (!gestao(usuario) && imovel.criado_por !== usuario.id))
				throw new ErroDominio("Somente a gestão ou o responsável pelo imóvel pode reabri-lo.", 403);
			if (revisados)
				throw new ErroDominio(
					"Este registro já possui cadastro vinculado. Abra a ficha para editar.",
					409,
				);
			if (!["disponivel", "reservado"].includes(imovel.status) || imovel.ativo === false)
				await repositorio.reativarImovel(banco, imovel.id);
			await repositorio.marcarReaberto(banco, evento.id, imovel.id);
			return { id: imovel.id };
		}
		const validacao = validarDadosImovel(revisados, false);
		const { dados } = validacao;
		const erros = [
			...validacao.erros,
			...validarValoresFinalidade(dados),
			...complementosImovel.enderecoObrigatorio(dados),
			...(await validarCaracteristicas(executor, dados.caracteristicas ?? [], dados)),
			...(await contatosVinculados.validar(executor, dados, usuario)),
			...(await complementosImovel.validarVinculos(executor, dados.dados_complementares)),
		];
		if (erros.length) throw new ErroDominio(erros.join(" "), 400, { erros });
		const { fotos: novasFotos, caracteristicas = [], proprietarios, ...campos } = dados;
		const fotos =
			novasFotos ??
			(evento.dados.fotos ?? []).map((foto) => (typeof foto === "string" ? foto : foto.url));
		Object.assign(campos, {
			status: "disponivel",
			ativo: true,
			publicado_site: false,
			publicar_portais: false,
			destaque: false,
			criado_por: usuario.id,
			codigo_referencia: `IMV-${randomBytes(8).toString("hex").toUpperCase()}`,
		});
		// O cadastro do imóvel ainda é feito no `pg` cru; passa ao Drizzle com o módulo de imóveis.
		const colunas = Object.keys(campos);
		const criado = unico(
			await executor.query<{ id: string }>(
				`INSERT INTO imoveis(${colunas.join(",")}) VALUES(${colunas.map((_, posicao) => `$${posicao + 1}`).join(",")}) RETURNING id`,
				Object.values(campos),
			),
		);
		await repositorio.inserirFotos(banco, criado.id, fotos);
		await salvarCaracteristicas(executor, criado.id, caracteristicas);
		await contatosVinculados.salvarProprietarios(executor, criado.id, proprietarios);
		await repositorio.marcarReaberto(banco, evento.id, criado.id);
		return { id: criado.id };
	});
}

/** Origens aceitas de um evento do Arquivo. */
const ORIGENS = ["imobiliaria", "concorrente", "externo"] as const;

/** Períodos da lista do Arquivo. */
const PERIODOS = ["5anos", "todos", "personalizado"] as const;

/**
 * Registro do Arquivo como a pessoa pode vê-lo: a gestão vê todos; o corretor, os seus.
 *
 * @param usuario - Quem consulta.
 * @param evento - Autor do registro.
 * @param evento.criado_por - Id do autor.
 *
 * @returns `true` quando o registro é visível.
 */
const podeVerEvento = (usuario: Usuario, evento: { criado_por: string | null }) =>
	gestao(usuario) || evento.criado_por === usuario.id;

/**
 * Registra no Arquivo uma venda ou locação histórica (da imobiliária, de concorrente ou externa).
 * O registro não publica imóveis nem altera o cadastro vinculado.
 *
 * @param usuario - Quem registra.
 * @param entrada - Corpo com `dados` do imóvel, `data_evento`, `origem` e `imovel_id` opcional.
 *
 * @returns O evento registrado.
 */
export async function registrarEvento(usuario: Usuario, entrada: unknown) {
	const corpo = corpoDe(entrada);
	const validacao = validarDadosImovel(corpo.dados, false);
	const { dados } = validacao;
	const erros = [...validacao.erros, ...complementosImovel.enderecoObrigatorio(dados, true)];
	const { data_evento: dataEvento, origem, imovel_id: imovelId } = corpo;
	if (!dataValida(dataEvento)) erros.push("Informe uma data válida do evento.");
	const origemValida = ORIGENS.find((opcao) => opcao === origem);
	if (!origemValida) erros.push("Informe a origem do evento.");
	const vinculo = imovelId || undefined;
	if (vinculo !== undefined && (typeof vinculo !== "string" || !/^[0-9a-f-]{36}$/i.test(vinculo)))
		erros.push("Imóvel vinculado inválido.");
	if (erros.length || !dataValida(dataEvento) || !origemValida || typeof vinculo === "object")
		throw new ErroDominio(erros.join(" "), 400, { erros });
	return emTransacao(async ({ banco, executor }) => {
		if (typeof vinculo === "string") {
			const imovel = await repositorio.visibilidadeImovel(banco, vinculo);
			if (!imovel || !podeVer(usuario, imovel))
				throw new ErroDominio("Registro não encontrado.", 404);
		}
		const {
			publicado_site: _site,
			publicar_portais: _portais,
			destaque: _destaque,
			...historico
		} = dados;
		const codigos = historico.caracteristicas ?? [];
		const detalhes = await arquivoSnapshot.caracteristicas(executor, codigos);
		if (detalhes.length !== codigos.length) {
			const falta = "Característica não encontrada no catálogo.";
			throw new ErroDominio(falta, 400, { erros: [falta] });
		}
		return repositorio.inserirEvento(banco, {
			dados: { ...historico, caracteristicas_detalhes: detalhes },
			data_evento: dataEvento,
			origem: origemValida,
			criado_por: usuario.id,
			imovel_id: typeof vinculo === "string" ? vinculo : null,
		});
	});
}

/**
 * Recusa a edição de um registro do Arquivo, que é histórico: quem o vê é orientado a reabrir.
 *
 * @param usuario - Quem tenta editar.
 * @param id - Id do evento.
 */
export async function recusarEdicaoEvento(usuario: Usuario, id: string): Promise<never> {
	const evento = await repositorio.buscarEvento(conexaoPadrao().banco, id);
	if (!evento || !podeVerEvento(usuario, evento))
		throw new ErroDominio("Registro não encontrado.", 404);
	throw new ErroDominio(
		"O Arquivo é histórico e não pode ser editado. Reabra o cadastro do imóvel.",
		409,
	);
}

/**
 * Registro do Arquivo com todos os dados guardados.
 *
 * @param usuario - Quem consulta.
 * @param id - Id do evento.
 *
 * @returns O evento.
 */
export async function detalharEvento(usuario: Usuario, id: string) {
	const evento = await repositorio.buscarEvento(conexaoPadrao().banco, id);
	if (!evento || !podeVerEvento(usuario, evento))
		throw new ErroDominio("Registro não encontrado.", 404);
	return evento;
}

/**
 * Lista paginada do Arquivo com os filtros do catálogo de imóveis, por período (últimos cinco
 * anos por padrão). O corretor só vê os próprios registros.
 *
 * @param usuario - Quem consulta.
 * @param consulta - Filtros da URL, `periodo`, `data_inicio` e `data_fim`.
 *
 * @returns Os eventos com a foto de capa, o total, a página e o total de páginas.
 */
export async function listarEventos(usuario: Usuario, consulta: Record<string, unknown>) {
	const filtros = construirFiltros({ ...consulta, status: consulta.status || "todos" }, true, true);
	const periodo = PERIODOS.find((opcao) => opcao === (consulta.periodo || "5anos"));
	if (!periodo) filtros.erros.push("Período inválido.");
	const { data_inicio: inicio, data_fim: fim } = consulta;
	for (const data of [inicio, fim])
		if (data !== undefined && data !== "" && !dataValida(data))
			filtros.erros.push("Data inválida.");
	if (periodo === "personalizado" && (!inicio || !fim))
		filtros.erros.push("Informe o início e o fim do período.");
	if (dataValida(inicio) && dataValida(fim) && inicio > fim)
		filtros.erros.push("O início deve preceder o fim.");
	if (filtros.erros.length)
		throw new ErroDominio(filtros.erros.join(" "), 400, { erros: filtros.erros });
	let where = filtros.where || "WHERE TRUE";
	const { valores } = filtros;
	if (!gestao(usuario)) {
		valores.push(usuario.id);
		where += ` AND e.criado_por=$${valores.length}`;
	}
	if (periodo === "5anos")
		where +=
			" AND e.data_evento BETWEEN (CURRENT_DATE - INTERVAL '5 years')::date AND CURRENT_DATE";
	if (periodo === "personalizado") {
		valores.push(inicio, fim);
		where += ` AND e.data_evento BETWEEN $${valores.length - 1}::date AND $${valores.length}::date`;
	}
	const { total, eventos } = await repositorio.listarEventos(
		conexaoPadrao().executor,
		where,
		valores,
		{ limite: filtros.limit, deslocamento: (filtros.page - 1) * filtros.limit },
	);
	return {
		dados: eventos.map((evento) => ({
			...evento.dados,
			...evento,
			foto_capa:
				evento.dados.foto_capa ||
				evento.dados.fotos?.find((foto) => foto.is_capa)?.url ||
				evento.dados.fotos?.[0]?.url ||
				null,
		})),
		total,
		page: filtros.page,
		total_paginas: Math.ceil(total / filtros.limit),
	};
}
