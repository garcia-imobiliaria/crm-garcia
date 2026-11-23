import * as vitrine from "@crm/domain/src/vitrine/servico";

import { parametro } from "../validacoes/parametros";

import { tratarErroDominio } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * GET /publico/imoveis: busca pública dos imóveis publicados, sem dados privados nem endereço
 * exato.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function listar(req: Request, res: Response, next: NextFunction) {
	try {
		res.json(await vitrine.listar(req.query));
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /publico/imoveis/:id: ficha pública de um imóvel publicado.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function buscar(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await vitrine.detalhar(parametro(req, "id"));
		if (dados) res.json({ dados });
		else res.status(404).end();
	} catch (erro) {
		next(erro);
	}
}

/**
 * GET /publico/fotos/:nome: serve uma foto de imóvel publicado.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function foto(req: Request, res: Response, next: NextFunction) {
	try {
		const caminho = await vitrine.arquivoDaFoto(parametro(req, "nome"));
		if (!caminho) {
			res.status(404).end();
			return;
		}
		res.set("Cache-Control", "no-store");
		res.sendFile(caminho, (erro) => {
			if (erro && !res.headersSent) res.status(404).end();
		});
	} catch (erro) {
		next(erro);
	}
}

export { listar, buscar, foto };
