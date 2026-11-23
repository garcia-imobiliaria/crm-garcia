import * as fotos from "@crm/domain/src/imoveis/fotos";

import { parametro } from "../validacoes/parametros";

import { comoErro, tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * Corpo da requisição como registro.
 *
 * @param req - Requisição HTTP.
 *
 * @returns Os campos do corpo, ou um registro vazio.
 */
const corpoDe = (req: Request): Record<string, unknown> =>
	typeof req.body === "object" && req.body !== null ? { ...req.body } : {};

/**
 * POST /imoveis/:id/fotos: grava uma foto enviada como corpo binário e devolve a galeria.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function enviar(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await fotos.enviarFoto(usuarioDe(req), parametro(req, "id"), {
			conteudo: req.body,
			mime: req.get("content-type")?.split(";")[0]?.toLowerCase() ?? "",
		});
		res.status(201).json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * PUT /imoveis/:id/fotos/ordem: reordena a galeria; a primeira foto vira a capa.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function ordenar(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await fotos.ordenarFotos(usuarioDe(req), parametro(req, "id"), corpoDe(req).ids);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * DELETE /imoveis/:id/fotos/:fotoId: remove uma foto e reordena as restantes.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function remover(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await fotos.removerFoto(
			usuarioDe(req),
			parametro(req, "id"),
			parametro(req, "fotoId"),
		);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /arquivos/:nome: serve uma foto local a quem pode ver o imóvel dono dela.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function ler(req: Request, res: Response, next: NextFunction) {
	try {
		const caminho = await fotos.arquivoDaFoto(usuarioDe(req), parametro(req, "nome"));
		res.set("X-Content-Type-Options", "nosniff");
		res.set("Content-Security-Policy", "default-src 'none'");
		res.sendFile(caminho, { cacheControl: false }, (erro) => {
			if (!erro) return;
			if (comoErro(erro).code === "ENOENT")
				res.status(404).json({ sucesso: false, mensagem: "Arquivo não encontrado." });
			else next(erro);
		});
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * PUT /imoveis/:id/fotos/:fotoId: altera o título de uma foto.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function renomear(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await fotos.renomearFoto(
			usuarioDe(req),
			parametro(req, "id"),
			parametro(req, "fotoId"),
			corpoDe(req).titulo,
		);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /imoveis/:id/fotos/remover: remove várias fotos de uma vez e reordena as restantes.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function removerLote(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await fotos.removerFotos(usuarioDe(req), parametro(req, "id"), corpoDe(req).ids);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

export { enviar, ordenar, remover, ler, renomear, removerLote };
