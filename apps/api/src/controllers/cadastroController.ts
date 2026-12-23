import * as revisao from "@crm/domain/src/cadastro/revisao";
import * as cadastro from "@crm/domain/src/cadastro/servico";

import { parametro } from "../validacoes/parametros";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * POST /cadastro/links: cria um link de ficha.
 *
 * @param req - Requisição autenticada.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function criarLink(req: Request, res: Response, next: NextFunction) {
	try {
		res
			.status(201)
			.json({ sucesso: true, dados: await cadastro.criarLink(usuarioDe(req), req.body) });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /cadastro/links: links que o usuário vê; `?contato_id=` traz só os de um contato.
 *
 * @param req - Requisição autenticada.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function listarLinks(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({ sucesso: true, dados: await cadastro.listarLinks(usuarioDe(req), req.query) });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * DELETE /cadastro/links/:id: revoga o link.
 *
 * @param req - Requisição autenticada.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function revogarLink(req: Request, res: Response, next: NextFunction) {
	try {
		await cadastro.revogarLink(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, dados: {} });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /cadastro/envios: fila de revisão.
 *
 * @param req - Requisição autenticada.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function listarEnvios(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({ sucesso: true, dados: await cadastro.listarEnvios(usuarioDe(req)) });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /cadastro/envios/:id/revisao: aprova ou rejeita um envio.
 *
 * @param req - Requisição autenticada.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function revisarEnvio(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({
			sucesso: true,
			dados: await revisao.revisarEnvio(usuarioDe(req), parametro(req, "id"), req.body),
		});
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /cadastro/envios/:id/documentos/:documentoId: baixa um documento do envio.
 *
 * @param req - Requisição autenticada.
 * @param res - Resposta binária.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function lerDocumento(req: Request, res: Response, next: NextFunction) {
	try {
		const arquivo = await cadastro.lerDocumento(
			usuarioDe(req),
			parametro(req, "id"),
			parametro(req, "documentoId"),
		);
		res.set({
			"Content-Type": arquivo.mime,
			"Content-Disposition": `${req.query.visualizar === "1" ? "inline" : "attachment"}; filename="documento"; filename*=UTF-8''${encodeURIComponent(arquivo.nome).replaceAll("'", "%27")}`,
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "default-src 'none'; sandbox",
		});
		res.send(arquivo.conteudo);
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}
