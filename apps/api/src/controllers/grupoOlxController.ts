import { timingSafeEqual } from "node:crypto";

import { conferirGrupoOlx, entregarAoPortal, tokenDoFeed } from "@crm/domain/src/portais/servico";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * GET /integracoes/grupo-olx.xml: anúncios para o portal, com token comparado em tempo constante.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function feed(req: Request, res: Response, next: NextFunction) {
	const esperado = tokenDoFeed(),
		recebido = String(req.query.token || "");
	if (
		!esperado ||
		Buffer.byteLength(esperado) !== Buffer.byteLength(recebido) ||
		!timingSafeEqual(Buffer.from(esperado), Buffer.from(recebido))
	) {
		res.status(404).end();
		return;
	}
	try {
		const { xml } = await entregarAoPortal();
		res.set("Cache-Control", "no-store");
		if (xml === null)
			res
				.status(503)
				.type("text/plain")
				.send("Feed temporariamente indisponível. Consulte a conferência no CRM.");
		else res.type("application/xml").send(xml);
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /api/integracoes/grupo-olx: relatório de conferência do feed; `exportar=1` inclui o XML.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function conferir(req: Request, res: Response, next: NextFunction) {
	try {
		const { xml, ...dados } = await conferirGrupoOlx(usuarioDe(req));
		if (req.query.exportar !== "1") res.json({ sucesso: true, dados });
		else if (xml === null)
			res.status(422).json({
				sucesso: false,
				mensagem: "Ainda não há anúncio pronto para o arquivo. Confira as pendências.",
				dados,
			});
		else res.json({ sucesso: true, dados: { ...dados, xml } });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}
export { conferir, feed };
