import { COLUNAS_CARACTERISTICA } from "@crm/domain/comum/colunas";
import pool from "@crm/domain/comum/pool";
import { grupoTipo, TIPOS_BASE } from "@crm/domain/imoveis/caracteristicas";

import type { NextFunction, Request, Response } from "express";

/** GET /caracteristicas: catálogo de características ativas. */
async function listarCaracteristicas(req: Request, res: Response, next: NextFunction) {
	try {
		const { rows } = await pool.query(
			`SELECT ${COLUNAS_CARACTERISTICA} FROM caracteristicas ORDER BY ordem, codigo`,
		);
		const { rows: tiposExistentes } = await pool.query<{ tipo_imovel: string }>(
			"SELECT DISTINCT tipo_imovel FROM imoveis ORDER BY tipo_imovel",
		);
		const tipos = [
			...new Set([...TIPOS_BASE, ...tiposExistentes.map((linha) => linha.tipo_imovel)]),
		].map((valor) => ({ valor, grupo: grupoTipo(valor) }));
		return res.json({ sucesso: true, dados: rows, tipos });
	} catch (erro) {
		next(erro);
		return;
	}
}
export { listarCaracteristicas };
