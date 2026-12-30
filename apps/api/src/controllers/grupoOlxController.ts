import { timingSafeEqual } from "node:crypto";

import { conferirGrupoOlx, feedGrupoOlx } from "@crm/domain/src/portais/servico";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

interface OpcoesFeed {
	/** Monta o feed: o público, ou a conferência que exige a gestão. */
	montar: () => ReturnType<typeof feedGrupoOlx>;

	/** Baixa o XML em vez de apenas conferir pendências. */
	exportar: boolean;

	/** Entrega pública do XML, autenticada por token. */
	feedPublico?: boolean;
}

/**
 * GET /integracoes/grupo-olx.xml: feed VRSync público, protegido por token comparado em tempo
 * constante.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function feed(req: Request, res: Response, next: NextFunction) {
	const esperado = process.env.OLX_FEED_TOKEN || "",
		recebido = String(req.query.token || "");
	if (
		esperado.length < 32 ||
		Buffer.byteLength(esperado) !== Buffer.byteLength(recebido) ||
		!timingSafeEqual(Buffer.from(esperado), Buffer.from(recebido))
	) {
		res.status(404).end();
		return;
	}
	await enviarFeed(res, next, { montar: feedGrupoOlx, exportar: true, feedPublico: true });
}

/**
 * GET /api/integracoes/grupo-olx: relatório de conferência do feed, com exportação opcional do XML.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function conferir(req: Request, res: Response, next: NextFunction) {
	await enviarFeed(res, next, {
		montar: () => conferirGrupoOlx(usuarioDe(req)),
		exportar: req.query.exportar === "1",
	});
}

/**
 * Responde o feed: o XML público, ou o relatório de conferência com o XML opcional.
 *
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 * @param opcoes - Como responder.
 * @param opcoes.montar - Monta o feed.
 * @param opcoes.exportar - Inclui o XML (ou o recusa com pendências).
 * @param opcoes.feedPublico - Entrega pública: só o XML, sem o relatório.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function enviarFeed(
	res: Response,
	next: NextFunction,
	{ montar, exportar, feedPublico }: OpcoesFeed,
) {
	try {
		const dados = await montar();
		if (feedPublico) {
			res.set("Cache-Control", "no-store");
			if (!dados.exportavel)
				return res
					.status(503)
					.type("text/plain")
					.send("Feed temporariamente indisponível. Consulte a conferência no CRM.");
			return res.type("application/xml").send(dados.xml);
		}
		if (exportar && !dados.exportavel)
			return res.status(422).json({
				sucesso: false,
				mensagem: "Ainda não há anúncio pronto para o arquivo. Confira as pendências.",
				dados: { ...dados, xml: undefined },
			});
		return res.json({ sucesso: true, dados: exportar ? dados : { ...dados, xml: undefined } });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
		return;
	}
}
export { conferir, feed };
