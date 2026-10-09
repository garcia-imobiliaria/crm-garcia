const pool = require("../db/pool");
const { prepararFeed } = require("../services/grupoOlx");
const { timingSafeEqual } = require("node:crypto");
async function feed(req, res, next) {
	const esperado = process.env.OLX_FEED_TOKEN || "",
		recebido = String(req.query.token || "");
	if (
		esperado.length < 32 ||
		Buffer.byteLength(esperado) !== Buffer.byteLength(recebido) ||
		!timingSafeEqual(Buffer.from(esperado), Buffer.from(recebido))
	)
		return res.status(404).end();
	return conferir({ ...req, query: { exportar: "1" }, feedPublico: true }, res, next);
}
async function conferir(req, res, next) {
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
		if (req.feedPublico) {
			res.set("Cache-Control", "no-store");
			if (!dados.exportavel)
				return res
					.status(503)
					.type("text/plain")
					.send("Feed temporariamente indisponível. Consulte a conferência no CRM.");
			return res.type("application/xml").send(dados.xml);
		}
		if (req.query.exportar === "1" && !dados.exportavel)
			return res.status(422).json({
				sucesso: false,
				mensagem: "Corrija todas as pendências antes de baixar o XML.",
				dados: { ...dados, xml: undefined },
			});
		if (req.query.exportar !== "1") delete dados.xml;
		return res.json({ sucesso: true, dados });
	} catch (erro) {
		return next(erro);
	}
}
module.exports = { conferir, feed };
