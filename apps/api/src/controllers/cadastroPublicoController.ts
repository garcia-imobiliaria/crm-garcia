import * as publico from "@crm/domain/src/cadastro/publico";

import { parametro } from "../validacoes/parametros";

import { tratarErroDominio } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * GET /publico/cadastros/:token: abre o formulário do link, com o rascunho salvo.
 *
 * @param req - Requisição pública.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function abrir(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({ sucesso: true, dados: await publico.abrirFormulario(parametro(req, "token")) });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * PUT /publico/cadastros/:token: salva o rascunho.
 *
 * @param req - Requisição pública.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function salvarRascunho(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({
			sucesso: true,
			dados: await publico.salvarRascunho(parametro(req, "token"), req.body),
		});
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /publico/cadastros/:token/documentos/:pessoa/:tipo: anexa um documento. O nome do arquivo
 * vem em `X-File-Name`, codificado como componente de URL.
 *
 * @param req - Requisição pública, com o arquivo no corpo.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function anexarDocumento(req: Request, res: Response, next: NextFunction) {
	try {
		const documento = await publico.anexarDocumento(
			parametro(req, "token"),
			{
				conteudo: req.body,
				mime: req.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "",
				nome: req.get("x-file-name"),
			},
			{ pessoa: req.params.pessoa, tipo: req.params.tipo },
		);
		res.status(201).json({ sucesso: true, dados: documento });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /publico/cadastros/:token/enviar: envia a ficha para a revisão.
 *
 * @param req - Requisição pública.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function enviar(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({ sucesso: true, dados: await publico.enviar(parametro(req, "token"), req.body) });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}
