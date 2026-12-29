import * as solicitacoes from "@crm/domain/src/solicitacoes/servico";

import { parametro } from "../validacoes/parametros";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * GET /solicitacoes-edicao: pedidos de edição de imóveis, filtrados por status.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function listarEdicoes(req: Request, res: Response, next: NextFunction) {
	try {
		const pagina = await solicitacoes.listarEdicoes(usuarioDe(req), req.query);
		res.json({ sucesso: true, ...pagina });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /solicitacoes-edicao/:id/revisao: aprova ou recusa um pedido de edição.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function revisarEdicao(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await solicitacoes.revisarEdicao(usuarioDe(req), parametro(req, "id"), req.body);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /imoveis/:id/solicitacoes-exclusao: pede a exclusão de um imóvel à gestão.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function solicitarExclusao(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await solicitacoes.solicitarExclusao(
			usuarioDe(req),
			parametro(req, "id"),
			req.body,
		);
		res.status(201).json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /solicitacoes-exclusao: pedidos de exclusão, filtrados por status.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function listarExclusoes(req: Request, res: Response, next: NextFunction) {
	try {
		const pagina = await solicitacoes.listarExclusoes(usuarioDe(req), req.query);
		res.json({ sucesso: true, ...pagina });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /solicitacoes-exclusao/:id/revisao: aprova (excluindo o imóvel) ou recusa um pedido de
 * exclusão.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function revisarExclusao(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await solicitacoes.revisarExclusao(
			usuarioDe(req),
			parametro(req, "id"),
			req.body,
		);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /solicitacoes/contagens: pedidos à espera de decisão e decisões que o corretor não viu.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function contagens(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({ sucesso: true, dados: await solicitacoes.contagens(usuarioDe(req)) });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /solicitacoes-edicao/vistas e /solicitacoes-exclusao/vistas: o corretor viu as decisões da
 * página.
 *
 * @param tipo - Tipo de pedido.
 *
 * @returns O tratador da rota.
 */
const marcarVistas =
	(tipo: "edicao" | "exclusao") => async (req: Request, res: Response, next: NextFunction) => {
		try {
			const dados = await solicitacoes.marcarVistas(usuarioDe(req), tipo, req.body);
			res.json({ sucesso: true, dados });
		} catch (erro) {
			tratarErroDominio(erro, res, next);
		}
	};

export {
	contagens,
	listarEdicoes,
	listarExclusoes,
	marcarVistas,
	revisarEdicao,
	revisarExclusao,
	solicitarExclusao,
};
