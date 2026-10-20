import { randomBytes } from "node:crypto";

import { filtro, parametrosFiltro } from "@crm/domain/acesso/acessoContatos";
import * as acesso from "@crm/domain/acesso/acessoImoveis";
import { COLUNAS_IMOVEL } from "@crm/domain/comum/colunas";
import { conexaoDe } from "@crm/domain/comum/conexao";
import pool from "@crm/domain/comum/pool";
import transacao from "@crm/domain/comum/transacao";
import { unico } from "@crm/domain/comum/unico";
import * as alterarImovel from "@crm/domain/imoveis/alterarImovel";
import {
	buscarCaracteristicas,
	salvarCaracteristicas,
	validarCaracteristicas,
} from "@crm/domain/imoveis/caracteristicas";
import * as complementosImovel from "@crm/domain/imoveis/complementosImovel";
import * as contatosVinculados from "@crm/domain/imoveis/contatosVinculados";
import * as fichaCompleta from "@crm/domain/imoveis/fichaCompleta";
import { construirFiltros } from "@crm/domain/imoveis/filtrosImoveis";
import * as solicitacoes from "@crm/domain/solicitacoes/servico";

import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { DadosImovel, Imovel } from "@crm/domain/comum/tipos";
import type { FichaImovel } from "@crm/domain/imoveis/fichaCompleta";

/**
 * POST /imoveis: cadastra um imóvel com fotos, características, proprietários e contatos vinculados.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function criarImovel(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const criado = await transacao(
			async (
				client,
			): Promise<{ erros: string[] } | { imovel: Imovel & { caracteristicas: string[] } }> => {
				const { fotos = [], caracteristicas = [], proprietarios, ...dados }: DadosImovel = req.body;
				const erros = [
					...(await validarCaracteristicas(client, caracteristicas, dados)),
					...(await complementosImovel.validarVinculos(client, dados.dados_complementares)),
					...(await contatosVinculados.validar(
						client,
						{ proprietarios, dados_complementares: dados.dados_complementares },
						usuario,
					)),
				];
				dados.meta_descricao_site = complementosImovel.metaDescricao(dados);
				if (erros.length) return { erros };
				dados.codigo_referencia = `IMV-${randomBytes(8).toString("hex").toUpperCase()}`;
				dados.criado_por = usuario.id;
				dados.ativo = dados.status !== "inativo";
				const colunas = Object.keys(dados);
				const criado = unico(
					await client.query<Imovel>(
						`INSERT INTO imoveis (${colunas.join(", ")}) VALUES (${colunas.map((_, posicao) => `$${posicao + 1}`).join(", ")}) RETURNING *`,
						Object.values(dados),
					),
				);
				for (const [ordem, foto] of fotos.entries()) {
					await client.query(
						"INSERT INTO imovel_fotos (imovel_id, url, ordem, is_capa) VALUES ($1, $2, $3, $4)",
						[criado.id, foto, ordem, ordem === 0],
					);
				}
				await salvarCaracteristicas(client, criado.id, caracteristicas);
				await contatosVinculados.salvarProprietarios(client, criado.id, proprietarios);
				return { imovel: { ...criado, caracteristicas } };
			},
		);
		if ("erros" in criado) return res.status(400).json({ sucesso: false, erros: criado.erros });
		return res.status(201).json({ sucesso: true, dados: criado.imovel });
	} catch (erro) {
		next(erro);
		return;
	}
}

/**
 * GET /imoveis: listagem paginada e filtrada dos imóveis visíveis ao usuário.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function listarImoveis(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const {
			where: filtro,
			valores,
			erros,
			page,
			limit,
			caracteristicas,
			localizado,
		} = construirFiltros(req.query, usuario.perfil !== "marketing");
		const where = acesso.filtrarConsulta(filtro, valores, usuario);
		if (erros.length) return res.status(400).json({ sucesso: false, erros });
		if (caracteristicas.length) {
			const catalogo = await pool.query(
				"SELECT codigo FROM caracteristicas WHERE codigo = ANY($1::text[])",
				[caracteristicas],
			);
			if (catalogo.rows.length !== caracteristicas.length)
				return res
					.status(400)
					.json({ sucesso: false, erros: ["Característica não encontrada no catálogo."] });
		}
		const { rows: contagem } = await pool.query(
			`SELECT count(*)::int AS total, count(*) FILTER (WHERE ${localizado})::int AS com_localizacao FROM imoveis i ${where}`,
			valores,
		);
		const { rows } = await pool.query(
			`
      SELECT i.*, (SELECT url FROM imovel_fotos f WHERE f.imovel_id = i.id ORDER BY f.is_capa DESC, f.ordem, f.id LIMIT 1) AS foto_capa
      FROM imoveis i ${where} ORDER BY i.criado_em DESC, i.id DESC
      LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
			[...valores, limit, (page - 1) * limit],
		);
		return res.json({
			sucesso: true,
			dados: rows.map((imovel) => acesso.apresentar(imovel, usuario)),
			page,
			limit,
			total: contagem[0].total,
			total_paginas: Math.ceil(contagem[0].total / limit),
			localizacao: {
				com: contagem[0].com_localizacao,
				sem: contagem[0].total - contagem[0].com_localizacao,
			},
		});
	} catch (erro) {
		next(erro);
		return;
	}
}

/**
 * GET /imoveis/:id: ficha completa do imóvel.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function buscarImovel(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const id = parametro(req, "id");
		const { rows } = await pool.query<Imovel>(
			`SELECT ${COLUNAS_IMOVEL} FROM imoveis WHERE id = $1`,
			[id],
		);
		if (!rows[0] || !acesso.podeVer(usuario, rows[0]))
			return res.status(404).json({ sucesso: false, mensagem: "Imóvel não encontrado." });
		const { rows: fotos } = await pool.query(
			"SELECT id, url, ordem, is_capa, titulo FROM imovel_fotos WHERE imovel_id = $1 ORDER BY is_capa DESC, ordem, id",
			[id],
		);
		const caracteristicas = await buscarCaracteristicas(pool, id);
		const historico = await pool.query(
			"SELECT campos, criado_em FROM imovel_historico WHERE imovel_id=$1 ORDER BY criado_em DESC LIMIT 50",
			[id],
		);
		const proprietarios =
			acesso.gestao(usuario) || rows[0].criado_por === usuario.id ?
				(
					await pool.query<{ id: string; nome: string; percentual: number }>(
						`SELECT c.id, c.nome, ip.percentual FROM imovel_proprietarios ip JOIN contatos c ON c.id=ip.contato_id WHERE ip.imovel_id=$1 AND ${filtro(usuario, "c", "$2")}`,
						[id, ...parametrosFiltro(usuario)],
					)
				).rows
			:	[];
		const ficha: FichaImovel = { ...rows[0], historico: historico.rows, proprietarios };
		await fichaCompleta.completar(
			pool,
			ficha,
			usuario,
			fotos,
			caracteristicas.map((caracteristica) => caracteristica.codigo),
		);
		return res.json({
			sucesso: true,
			dados: acesso.apresentar(
				{
					...ficha,
					fotos,
					caracteristicas: caracteristicas.map((caracteristica) => caracteristica.codigo),
					caracteristicas_detalhes: caracteristicas,
				},
				usuario,
			),
		});
	} catch (erro) {
		next(erro);
		return;
	}
}

/**
 * PUT /imoveis/:id: edita o imóvel ou, sem permissão direta, registra um pedido de edição.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function atualizarImovel(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const resultado = await transacao(async (client) => {
			const { rows } = await client.query<Imovel>(
				`SELECT ${COLUNAS_IMOVEL} FROM imoveis WHERE id=$1 FOR UPDATE`,
				[parametro(req, "id")],
			);
			const atual = rows[0];
			if (!atual || !acesso.podeVer(usuario, atual))
				return { status: 404, mensagem: "Imóvel não encontrado." };
			if (usuario.perfil === "corretor" && atual.criado_por !== usuario.id)
				return solicitacoes.solicitarEdicao(conexaoDe(client), atual, req.body, usuario);
			return alterarImovel.aplicar(client, atual, req.body, usuario);
		});
		return res
			.status(resultado.status || ("pendente" in resultado ? 202 : 200))
			.json({ sucesso: !resultado.status, ...resultado });
	} catch (erro) {
		next(erro);
		return;
	}
}

/**
 * DELETE /imoveis/:id: exclui o imóvel e aprova os pedidos de exclusão pendentes dele.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function removerImovel(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const removido = await transacao(async (client) => {
			const { rows } = await client.query("SELECT id FROM imoveis WHERE id = $1 FOR UPDATE", [
				parametro(req, "id"),
			]);
			if (!rows[0]) return false;
			await client.query(
				"UPDATE solicitacoes_exclusao SET status = 'aprovada', revisado_por = $2, revisado_em = now() WHERE imovel_id = $1 AND status = 'pendente'",
				[parametro(req, "id"), usuario.id],
			);
			await client.query("DELETE FROM imoveis WHERE id = $1", [parametro(req, "id")]);
			return true;
		});
		if (!removido)
			return res.status(404).json({ sucesso: false, mensagem: "Imóvel não encontrado." });
		return res.status(204).send();
	} catch (erro) {
		next(erro);
		return;
	}
}
export { criarImovel, listarImoveis, buscarImovel, atualizarImovel, removerImovel };
