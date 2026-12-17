import { geocodificar } from "@crm/domain/src/enderecos/geocodificacao";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * POST /geocodificacao: converte um endereço em coordenadas pelo Google Geocoding e devolve as
 * partes do endereço encontrado.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function localizar(req: Request, res: Response, next: NextFunction) {
	try {
		const resultado = await geocodificar(usuarioDe(req), req.body);
		if (!resultado.ok) {
			res.status(resultado.status).json({ sucesso: false, mensagem: resultado.mensagem });
			return;
		}
		res.json({ sucesso: true, dados: resultado.dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}
export { localizar };
