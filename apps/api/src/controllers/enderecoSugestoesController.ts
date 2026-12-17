import { sugerirEnderecos } from "@crm/domain/src/enderecos/sugestoesEndereco";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * POST /enderecos/sugestoes: sugestões de endereço do Google enquanto o usuário digita, ou as
 * partes do endereço escolhido.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function buscar(req: Request, res: Response, next: NextFunction) {
	try {
		const resultado = await sugerirEnderecos(usuarioDe(req), req.body);
		if (!resultado.ok) {
			res.status(resultado.status).json({ sucesso: false, mensagem: resultado.mensagem });
			return;
		}
		res.json({ sucesso: true, dados: resultado.dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}
export { buscar };
