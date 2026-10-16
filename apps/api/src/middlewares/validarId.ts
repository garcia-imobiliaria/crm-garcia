import { parametro } from "../validacoes/parametros";

import type { NextFunction, Request, Response } from "express";

export default (req: Request, res: Response, next: NextFunction) => {
	if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(parametro(req, "id"))) {
		return res.status(400).json({ sucesso: false, mensagem: "Identificador inválido." });
	}
	next();
};
