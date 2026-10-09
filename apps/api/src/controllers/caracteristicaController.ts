const pool = require("../db/pool");
const { TIPOS_BASE, grupoTipo } = require("../services/caracteristicas");
async function listarCaracteristicas(req, res, next) {
	try {
		const { rows } = await pool.query("SELECT * FROM caracteristicas ORDER BY ordem, codigo");
		const { rows: tiposExistentes } = await pool.query(
			"SELECT DISTINCT tipo_imovel FROM imoveis ORDER BY tipo_imovel",
		);
		const tipos = [...new Set([...TIPOS_BASE, ...tiposExistentes.map((t) => t.tipo_imovel)])].map(
			(valor) => ({ valor, grupo: grupoTipo(valor) }),
		);
		return res.json({ sucesso: true, dados: rows, tipos });
	} catch (erro) {
		return next(erro);
	}
}
module.exports = { listarCaracteristicas };
