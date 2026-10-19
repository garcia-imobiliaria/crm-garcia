import { timingSafeEqual } from "node:crypto";

import pool from "@crm/domain/comum/pool";
import { prepararFeed } from "@crm/domain/portais/grupoOlx";

import type { NextFunction, Request, Response } from "express";

interface OpcoesFeed {
	/** Baixa o XML em vez de apenas conferir pendências. */
	exportar: boolean;

	/** Entrega pública do XML, autenticada por token. */
	feedPublico?: boolean;
}

/** GET /integracoes/grupo-olx.xml: feed VRSync público, protegido por token comparado em tempo constante. */
async function feed(req: Request, res: Response, next: NextFunction) {
	const esperado = process.env.OLX_FEED_TOKEN || "",
		recebido = String(req.query.token || "");
	if (
		esperado.length < 32 ||
		Buffer.byteLength(esperado) !== Buffer.byteLength(recebido) ||
		!timingSafeEqual(Buffer.from(esperado), Buffer.from(recebido))
	)
		return res.status(404).end();
	return enviarFeed(req, res, next, { exportar: true, feedPublico: true });
}

/** GET /api/integracoes/grupo-olx: relatório de conferência do feed, com exportação opcional do XML. */
async function conferir(req: Request, res: Response, next: NextFunction) {
	return enviarFeed(req, res, next, { exportar: req.query.exportar === "1" });
}
async function enviarFeed(
	req: Request,
	res: Response,
	next: NextFunction,
	{ exportar, feedPublico }: OpcoesFeed,
) {
	try {
		const { rows } = await pool.query(`SELECT i.*,
      COALESCE((SELECT jsonb_agg(f ORDER BY f.is_capa DESC,f.ordem,f.id) FROM imovel_fotos f WHERE f.imovel_id=i.id),'[]') fotos,
      COALESCE((SELECT jsonb_agg(c ORDER BY c.ordem,c.codigo) FROM caracteristicas c JOIN imovel_caracteristicas ic ON ic.caracteristica_codigo=c.codigo WHERE ic.imovel_id=i.id),'[]') caracteristicas,
      COALESCE((SELECT jsonb_agg(m) FROM imovel_midias m WHERE m.imovel_id=i.id),'[]') midias
      FROM imoveis i WHERE i.publicar_portais=TRUE ORDER BY i.codigo_referencia,i.id`);
		const dados = prepararFeed(rows, {
			nome: process.env.OLX_CONTATO_NOME,
			email: process.env.OLX_CONTATO_EMAIL,
			telefone: process.env.OLX_CONTATO_TELEFONE,
		});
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
				mensagem: "Corrija todas as pendências antes de baixar o XML.",
				dados: { ...dados, xml: undefined },
			});
		return res.json({ sucesso: true, dados: exportar ? dados : { ...dados, xml: undefined } });
	} catch (erro) {
		next(erro);
		return;
	}
}
export { conferir, feed };
