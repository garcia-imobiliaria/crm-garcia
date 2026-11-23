import * as arquivo from "@crm/domain/src/arquivo/servico";

import { parametro } from "../validacoes/parametros";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * POST /imoveis/:id/fechamento: registra a venda ou locação no Arquivo, atualiza o status e tira
 * o imóvel do site e dos portais.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function fechar(req: Request, res: Response, next: NextFunction) {
	try {
		const fechamento = await arquivo.registrarFechamento(
			usuarioDe(req),
			parametro(req, "id"),
			req.body,
		);
		res.status(201).json({ sucesso: true, ...fechamento });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /arquivo/:id/reabrir: devolve o imóvel do registro ao estoque ou recria um a partir do
 * registro, com os dados revisados enviados.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function reabrir(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await arquivo.reabrir(usuarioDe(req), parametro(req, "id"), req.body);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /arquivo: lista paginada do Arquivo, com os filtros do catálogo e o período.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function listar(req: Request, res: Response, next: NextFunction) {
	try {
		const pagina = await arquivo.listarEventos(usuarioDe(req), req.query);
		res.json({ sucesso: true, ...pagina });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /arquivo/:id: um registro do Arquivo.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function detalhar(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await arquivo.detalharEvento(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /arquivo: registra uma venda ou locação histórica.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function registrar(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await arquivo.registrarEvento(usuarioDe(req), req.body);
		res.status(201).json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * PUT /arquivo/:id: recusa a edição; o Arquivo é histórico e se reabre como cadastro novo.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function editar(req: Request, res: Response, next: NextFunction) {
	try {
		await arquivo.recusarEdicaoEvento(usuarioDe(req), parametro(req, "id"));
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

export { fechar, reabrir, listar, detalhar, registrar, editar };
