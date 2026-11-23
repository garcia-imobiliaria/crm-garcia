import * as imoveis from "@crm/domain/src/imoveis/servico";

import type { NextFunction, Request, Response } from "express";

/**
 * GET /caracteristicas: catálogo de características e os tipos de imóvel.
 *
 * @param _req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function listarCaracteristicas(_req: Request, res: Response, next: NextFunction) {
	try {
		res.json({ sucesso: true, ...(await imoveis.catalogo()) });
	} catch (erro) {
		next(erro);
	}
}
export { listarCaracteristicas };
