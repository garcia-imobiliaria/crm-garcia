import type { NextFunction, Request, Response } from "express";

import type { Perfil } from "@crm/shared";

export default (...perfis: Perfil[]) =>
	(req: Request, res: Response, next: NextFunction) => {
		if (!req.usuario || !perfis.includes(req.usuario.perfil)) {
			return res
				.status(403)
				.json({ sucesso: false, mensagem: "Seu perfil não tem permissão para esta operação." });
		}
		next();
	};
