import { podeVer } from "@crm/domain/acesso/acessoImoveis";
import { COLUNAS_SOLICITACAO_EXCLUSAO } from "@crm/domain/comum/colunas";
import pool from "@crm/domain/comum/pool";
import transacao from "@crm/domain/comum/transacao";

import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Imovel } from "@crm/domain/comum/tipos";

interface Resultado {
	status?: number;
	mensagem?: string;
	dados?: unknown;
	statusFinal?: string;
}

/** POST /imoveis/:id/solicitacoes-exclusao: pede a exclusão de um imóvel à gestão. */
async function solicitarExclusao(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	const motivo = req.body?.motivo;
	if (motivo !== undefined && (typeof motivo !== "string" || motivo.length > 2000)) {
		return res
			.status(400)
			.json({ sucesso: false, mensagem: "Motivo deve ser um texto de até 2.000 caracteres." });
	}
	try {
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const { rows } = await client.query<
				Pick<
					Imovel,
					| "id"
					| "titulo"
					| "tipo_imovel"
					| "codigo_referencia"
					| "criado_por"
					| "visivel_corretores"
				>
			>(
				"SELECT id, titulo, tipo_imovel, codigo_referencia, criado_por, visivel_corretores FROM imoveis WHERE id = $1 FOR UPDATE",
				[parametro(req, "id")],
			);
			if (!rows[0] || !podeVer(usuario, rows[0]))
				return { status: 404, mensagem: "Imóvel não encontrado." };
			const existente = await client.query(
				"SELECT id FROM solicitacoes_exclusao WHERE imovel_id = $1 AND status = 'pendente'",
				[parametro(req, "id")],
			);
			if (existente.rows.length)
				return { status: 409, mensagem: "Este imóvel já possui uma solicitação pendente." };
			const { rows: criadas } = await client.query(
				"INSERT INTO solicitacoes_exclusao (imovel_id, codigo_referencia, titulo_imovel, solicitado_por, motivo) VALUES ($1, $2, $3, $4, $5) RETURNING *",
				[
					rows[0].id,
					rows[0].codigo_referencia,
					rows[0].titulo || `${rows[0].tipo_imovel} cód. ${rows[0].codigo_referencia}`,
					usuario.id,
					motivo?.trim() || null,
				],
			);
			return { dados: criadas[0] };
		});
		if (resultado.status)
			return res.status(resultado.status).json({ sucesso: false, mensagem: resultado.mensagem });
		return res.status(201).json({ sucesso: true, dados: resultado.dados });
	} catch (erro) {
		next(erro);
		return;
	}
}

/** GET /solicitacoes-exclusao: pedidos de exclusão, filtrados por status. */
async function listarSolicitacoes(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const { status = "pendente", page = "1" } = req.query;
		if (
			typeof status !== "string" ||
			!["pendente", "aprovada", "negada", "todos"].includes(status) ||
			typeof page !== "string" ||
			!/^\d+$/.test(page) ||
			Number(page) < 1 ||
			Number(page) > 1000000
		) {
			return res.status(400).json({ sucesso: false, mensagem: "Filtros inválidos." });
		}
		const valores: string[] = [];
		const condicoes: string[] = [];
		if (usuario.perfil === "corretor") {
			valores.push(usuario.id);
			condicoes.push(`s.solicitado_por = $${valores.length}`);
		}
		if (status !== "todos") {
			valores.push(status);
			condicoes.push(`s.status = $${valores.length}`);
		}
		const where = condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "";
		const { rows: contagem } = await pool.query(
			`SELECT count(*)::int AS total FROM solicitacoes_exclusao s ${where}`,
			valores,
		);
		const { rows } = await pool.query(
			`
      SELECT s.*, u.nome AS solicitante, r.nome AS revisor FROM solicitacoes_exclusao s
      JOIN usuarios u ON u.id = s.solicitado_por LEFT JOIN usuarios r ON r.id = s.revisado_por
      ${where} ORDER BY s.criado_em DESC, s.id DESC LIMIT 20 OFFSET $${valores.length + 1}`,
			[...valores, (Number(page) - 1) * 20],
		);
		return res.json({
			sucesso: true,
			dados: rows,
			total: contagem[0].total,
			page: Number(page),
			total_paginas: Math.ceil(contagem[0].total / 20),
		});
	} catch (erro) {
		next(erro);
		return;
	}
}

/** POST /solicitacoes-exclusao/:id/revisao: aprova (excluindo o imóvel) ou recusa um pedido de exclusão. */
async function revisarSolicitacao(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	if (!["aprovar", "negar"].includes(req.body?.decisao))
		return res.status(400).json({ sucesso: false, mensagem: "Decisão deve ser aprovar ou negar." });
	try {
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const { rows: inicial } = await client.query(
				"SELECT imovel_id FROM solicitacoes_exclusao WHERE id = $1",
				[parametro(req, "id")],
			);
			if (!inicial[0]) return { status: 404, mensagem: "Solicitação não encontrada." };
			// Mesma ordem de locks usada pela exclusão direta: imóvel, depois solicitação.
			if (inicial[0].imovel_id)
				await client.query("SELECT id FROM imoveis WHERE id = $1 FOR UPDATE", [
					inicial[0].imovel_id,
				]);
			const { rows } = await client.query(
				`SELECT ${COLUNAS_SOLICITACAO_EXCLUSAO} FROM solicitacoes_exclusao WHERE id = $1 FOR UPDATE`,
				[parametro(req, "id")],
			);
			const solicitacao = rows[0];
			if (solicitacao.status !== "pendente" || !solicitacao.imovel_id)
				return { status: 409, mensagem: "Esta solicitação já foi resolvida." };
			const status = req.body.decisao === "aprovar" ? "aprovada" : "negada";
			await client.query(
				"UPDATE solicitacoes_exclusao SET status = $2, revisado_por = $3, revisado_em = now() WHERE id = $1",
				[parametro(req, "id"), status, usuario.id],
			);
			if (status === "aprovada")
				await client.query("DELETE FROM imoveis WHERE id = $1", [solicitacao.imovel_id]);
			return { statusFinal: status };
		});
		if (resultado.status)
			return res.status(resultado.status).json({ sucesso: false, mensagem: resultado.mensagem });
		return res.json({ sucesso: true, dados: { status: resultado.statusFinal } });
	} catch (erro) {
		next(erro);
		return;
	}
}
export { solicitarExclusao, listarSolicitacoes, revisarSolicitacao };
