import * as vitrine from "@crm/domain/src/vitrine/servico";

import { parametro } from "../validacoes/parametros";

import { tratarErroDominio } from "./erros";
import { enviarObjeto } from "./objetos";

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
 * GET /publico/fotos/:id: serve uma foto guardada de imóvel publicado.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function foto(req: Request, res: Response, next: NextFunction) {
	try {
		const id = parametro(req, "id");
		// O conteúdo de uma foto nunca muda: quem já a tem só precisa saber se ela continua pública.
		const etiqueta = `"${id}"`;
		if (req.get("If-None-Match") === etiqueta && (await vitrine.fotoPublica(id))) {
			res.status(304).set({ "ETag": etiqueta, "Cache-Control": "no-store" }).end();
			return;
		}
		const objeto = await vitrine.abrirFoto(id);
		if (!objeto) {
			res.status(404).end();
			return;
		}
		res.set("ETag", etiqueta);
		await enviarObjeto(res, objeto, "sem-cache");
	} catch (erro) {
		next(erro);
	}
}

export { listar, buscar, foto };
