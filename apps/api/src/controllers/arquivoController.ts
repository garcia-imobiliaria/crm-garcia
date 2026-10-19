import * as arquivo from "@crm/domain/arquivo/servico";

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

export { fechar, reabrir };
