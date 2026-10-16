import * as complementosImovel from "../services/complementosImovel";
import { validarDadosImovel, validarValoresFinalidade } from "../validacoes/imovel";

import type { NextFunction, Request, Response } from "express";

export default (req: Request, res: Response, next: NextFunction) => {
	const parcial = req.method === "PUT";
	const { dados, erros } = validarDadosImovel(req.body, parcial);
	if (!parcial)
		erros.push(
			...validarValoresFinalidade(dados),
			...complementosImovel.enderecoObrigatorio(dados),
		);
	if (dados.destaque === true)
		erros.push("Destaque indisponível: a cota do integrador ainda não foi conectada.");
	if (erros.length) return res.status(400).json({ sucesso: false, erros });
	req.body = dados;
	next();
};
