import * as acessos from "@crm/domain/src/acessos/servico";

import { tratarErroDominio } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * POST /publico/acessos: conta uma visita à página de um imóvel ou um toque num botão de contato
 * do site.
 *
 * @param req - Requisição pública.
 * @param res - Resposta HTTP; 204 também quando o imóvel não está no site.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function registrar(req: Request, res: Response, next: NextFunction) {
	try {
		await acessos.registrar(req.body);
		res.status(204).end();
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}
