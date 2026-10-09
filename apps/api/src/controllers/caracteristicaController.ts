import type { Request, Response, NextFunction } from "express";
import pool from "../db/pool";
import { TIPOS_BASE, grupoTipo } from "../services/caracteristicas";

/** GET /caracteristicas: catálogo de características ativas. */
async function listarCaracteristicas(req: Request, res: Response, next: NextFunction) {
	try {
		const { rows } = await pool.query("SELECT * FROM caracteristicas ORDER BY ordem, codigo");
		const { rows: tiposExistentes } = await pool.query<{ tipo_imovel: string }>(
			"SELECT DISTINCT tipo_imovel FROM imoveis ORDER BY tipo_imovel",
		);
		const tipos = [...new Set([...TIPOS_BASE, ...tiposExistentes.map((t) => t.tipo_imovel)])].map(
			(valor) => ({ valor, grupo: grupoTipo(valor) }),
		);
		return res.json({ sucesso: true, dados: rows, tipos });
	} catch (erro) {
		next(erro);
		return;
	}
}
export { listarCaracteristicas };
