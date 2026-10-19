import { COLUNAS_IMOVEL, COLUNAS_SOLICITACAO_EDICAO } from "@crm/domain/comum/colunas";
import pool from "@crm/domain/comum/pool";
import transacao from "@crm/domain/comum/transacao";
import { unico } from "@crm/domain/comum/unico";
import * as alterar from "@crm/domain/imoveis/alterarImovel";
import { buscarCaracteristicas } from "@crm/domain/imoveis/caracteristicas";
import * as complementosImovel from "@crm/domain/imoveis/complementosImovel";
import { validarDadosImovel } from "@crm/domain/imoveis/validacaoImovel";

import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";
import type { PoolClient } from "pg";

import type { DadosImovel, Imovel, Usuario } from "@crm/domain/comum/tipos";

/** Desfecho de uma operação de edição: sucesso com `dados` ou falha com `status` HTTP. */
export interface Resultado {
	status?: number;
	mensagem?: string;
	erros?: string[];
	dados?: unknown;
	pendente?: boolean;
	solicitacao_id?: string;
}

interface SolicitacaoEdicao {
	status: string;
	base: Record<string, unknown>;
	alteracoes: DadosImovel;
}

/**
 * Registra uma proposta de alteração para aprovação da gestão.
 *
 * @param client - Transação em curso, com o imóvel travado.
 * @param atual - Imóvel como está gravado.
 * @param body - Alterações propostas, já validadas.
 * @param usuario - Corretor que propõe a alteração.
 *
 * @returns O pedido registrado (`pendente`) ou o erro com seu status HTTP.
 */
async function solicitar(
	client: PoolClient,
	atual: Imovel,
	body: DadosImovel,
	usuario: Usuario,
): Promise<Resultado> {
	const { dados_complementares } = body;
	if (
		"visivel_corretores" in body ||
		"publicado_site" in body ||
		"publicar_portais" in body ||
		"mostrar_valor_site" in body
	)
		return {
			status: 403,
			mensagem: "A visibilidade só pode ser definida pelo criador ou pela gestão.",
		};
	if (
		"proprietarios" in body ||
		(dados_complementares &&
			complementosImovel.PRIVADOS.some((campo) => campo in dados_complementares))
	)
		return {
			status: 403,
			mensagem: "Dados operacionais privados só podem ser alterados pelo criador ou pela gestão.",
		};
	const { erros, anteriores } = await alterar.validar(client, atual, body, usuario);
	if (erros.length) return { status: 400, erros, mensagem: erros.join(" ") };
	const existente = await client.query(
		"SELECT id FROM solicitacoes_edicao WHERE imovel_id=$1 AND solicitado_por=$2 AND status='pendente'",
		[atual.id, usuario.id],
	);
	if (existente.rows.length)
		return { status: 409, mensagem: "Você já tem uma alteração pendente para este imóvel." };
	const base = Object.fromEntries(
		Object.keys(body).map((coluna) => [
			coluna,
			coluna === "caracteristicas" ? anteriores
			: coluna === "dados_complementares" ?
				Object.fromEntries(
					Object.keys(dados_complementares ?? {}).map((campo) => [
						campo,
						atual.dados_complementares?.[campo] ?? null,
					]),
				)
			:	atual[coluna],
		]),
	);
	const { rows } = await client.query(
		"INSERT INTO solicitacoes_edicao (imovel_id,titulo_imovel,solicitado_por,alteracoes,base) VALUES ($1,$2,$3,$4,$5) RETURNING id",
		[
			atual.id,
			atual.titulo || `${atual.tipo_imovel} cód. ${atual.codigo_referencia}`,
			usuario.id,
			body,
			base,
		],
	);
	return {
		pendente: true,
		solicitacao_id: rows[0].id,
		mensagem: "Alterações enviadas para aprovação. O cadastro ainda não foi modificado.",
	};
}

/**
 * GET /solicitacoes-edicao: pedidos de edição de imóveis, filtrados por status.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function listar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const status = req.query.status || "pendente";
		const page = Number(req.query.page || 1);
		if (
			typeof status !== "string" ||
			!["pendente", "aprovada", "negada", "todos"].includes(status) ||
			!Number.isInteger(page) ||
			page < 1 ||
			page > 1000000
		)
			return res.status(400).json({ sucesso: false, mensagem: "Filtros inválidos." });
		const valores: string[] = [],
			condicoes: string[] = [];
		if (usuario.perfil === "corretor") {
			valores.push(usuario.id);
			condicoes.push(`s.solicitado_por=$${valores.length}`);
		}
		if (status !== "todos") {
			valores.push(status);
			condicoes.push(`s.status=$${valores.length}`);
		}
		const where = condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "";
		const total = unico(
			await pool.query<{ n: number }>(
				`SELECT count(*)::int AS n FROM solicitacoes_edicao s ${where}`,
				valores,
			),
		).n;
		const { rows } = await pool.query(
			`SELECT s.*,u.nome AS solicitante,r.nome AS revisor FROM solicitacoes_edicao s JOIN usuarios u ON u.id=s.solicitado_por LEFT JOIN usuarios r ON r.id=s.revisado_por ${where} ORDER BY s.criado_em DESC,s.id DESC LIMIT 20 OFFSET $${valores.length + 1}`,
			[...valores, (page - 1) * 20],
		);
		res.json({ sucesso: true, dados: rows, total, page, total_paginas: Math.ceil(total / 20) });
	} catch (erro) {
		next(erro);
	}
}

/**
 * POST /solicitacoes-edicao/:id/revisao: aprova ou recusa um pedido de edição; recusa a aprovação se o imóvel mudou desde o pedido.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function revisar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	if (!["aprovar", "negar"].includes(req.body?.decisao))
		return res.status(400).json({ sucesso: false, mensagem: "Decisão inválida." });
	try {
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const inicial = (
				await client.query<{ imovel_id: string | null }>(
					"SELECT imovel_id FROM solicitacoes_edicao WHERE id=$1",
					[parametro(req, "id")],
				)
			).rows[0];
			if (!inicial) return { status: 404, mensagem: "Pedido não encontrado." };
			const atual =
				inicial.imovel_id ?
					(
						await client.query<Imovel>(
							`SELECT ${COLUNAS_IMOVEL} FROM imoveis WHERE id=$1 FOR UPDATE`,
							[inicial.imovel_id],
						)
					).rows[0]
				:	null;
			const pedido = unico(
				await client.query<SolicitacaoEdicao>(
					`SELECT ${COLUNAS_SOLICITACAO_EDICAO} FROM solicitacoes_edicao WHERE id=$1 FOR UPDATE`,
					[parametro(req, "id")],
				),
			);
			if (pedido.status !== "pendente")
				return { status: 409, mensagem: "Este pedido já foi resolvido." };
			if (req.body.decisao === "aprovar") {
				if (!atual) return { status: 409, mensagem: "O imóvel foi excluído. Recuse este pedido." };
				const caracteristicas = (await buscarCaracteristicas(client, atual.id)).map(
					(caracteristica) => caracteristica.codigo,
				);
				const igual = (primeiro: unknown, segundo: unknown) =>
					JSON.stringify(Array.isArray(primeiro) ? [...primeiro].sort() : primeiro) ===
					JSON.stringify(Array.isArray(segundo) ? [...segundo].sort() : segundo);
				if (
					Object.entries(pedido.base).some(
						([campo, valor]) =>
							!igual(
								valor,
								campo === "caracteristicas" ? caracteristicas
								: campo === "dados_complementares" ?
									Object.fromEntries(
										Object.keys(valor as object).map((chave) => [
											chave,
											atual.dados_complementares?.[chave] ?? null,
										]),
									)
								:	atual[campo],
							),
					)
				)
					return {
						status: 409,
						mensagem:
							"Os campos foram alterados após o pedido. Recuse e solicite uma nova proposta para evitar sobrescrever dados.",
					};
				const validado = validarDadosImovel(pedido.alteracoes, true);
				if (validado.erros.length) return { status: 400, mensagem: validado.erros.join(" ") };
				const aplicado = await alterar.aplicar(client, atual, validado.dados, usuario);
				if (aplicado.status) return aplicado;
			}
			const status = req.body.decisao === "aprovar" ? "aprovada" : "negada";
			await client.query(
				"UPDATE solicitacoes_edicao SET status=$2,revisado_por=$3,revisado_em=now() WHERE id=$1",
				[parametro(req, "id"), status, usuario.id],
			);
			return { dados: { status } };
		});
		res.status(resultado.status || 200).json({ sucesso: !resultado.status, ...resultado });
	} catch (erro) {
		next(erro);
	}
}
export { solicitar, listar, revisar };
