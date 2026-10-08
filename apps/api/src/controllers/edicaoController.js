const pool = require("../db/pool");
const transacao = require("../db/transacao");
const alterar = require("../services/alterarImovel");
const { validarDadosImovel } = require("../validacoes/imovel");
const { buscarCaracteristicas } = require("../services/caracteristicas");

async function solicitar(client, atual, req) {
	if (
		"visivel_corretores" in req.body ||
		"publicado_site" in req.body ||
		"publicar_portais" in req.body ||
		"mostrar_valor_site" in req.body
	)
		return {
			status: 403,
			mensagem: "A visibilidade só pode ser definida pelo criador ou pela gestão.",
		};
	if (
		req.body.dados_complementares &&
		require("../services/complementosImovel").PRIVADOS.some(
			(k) => k in req.body.dados_complementares,
		)
	)
		return {
			status: 403,
			mensagem: "Dados operacionais privados só podem ser alterados pelo criador ou pela gestão.",
		};
	const { erros, anteriores } = await alterar.validar(client, atual, req.body);
	if (erros.length) return { status: 400, erros, mensagem: erros.join(" ") };
	const existente = await client.query(
		"SELECT id FROM solicitacoes_edicao WHERE imovel_id=$1 AND solicitado_por=$2 AND status='pendente'",
		[atual.id, req.usuario.id],
	);
	if (existente.rows.length)
		return { status: 409, mensagem: "Você já tem uma alteração pendente para este imóvel." };
	const base = Object.fromEntries(
		Object.keys(req.body).map((c) => [
			c,
			c === "caracteristicas"
				? anteriores
				: c === "dados_complementares"
					? Object.fromEntries(Object.keys(req.body[c]).map((k) => [k, atual[c]?.[k] ?? null]))
					: atual[c],
		]),
	);
	const { rows } = await client.query(
		"INSERT INTO solicitacoes_edicao (imovel_id,titulo_imovel,solicitado_por,alteracoes,base) VALUES ($1,$2,$3,$4,$5) RETURNING id",
		[
			atual.id,
			atual.titulo || `${atual.tipo_imovel} cód. ${atual.codigo_referencia}`,
			req.usuario.id,
			req.body,
			base,
		],
	);
	return {
		pendente: true,
		solicitacao_id: rows[0].id,
		mensagem: "Alterações enviadas para aprovação. O cadastro ainda não foi modificado.",
	};
}
async function listar(req, res, next) {
	try {
		const status = req.query.status || "pendente";
		const page = Number(req.query.page || 1);
		if (
			!["pendente", "aprovada", "negada", "todos"].includes(status) ||
			!Number.isInteger(page) ||
			page < 1 ||
			page > 1000000
		)
			return res.status(400).json({ sucesso: false, mensagem: "Filtros inválidos." });
		const valores = [],
			condicoes = [];
		if (req.usuario.perfil === "corretor") {
			valores.push(req.usuario.id);
			condicoes.push(`s.solicitado_por=$${valores.length}`);
		}
		if (status !== "todos") {
			valores.push(status);
			condicoes.push(`s.status=$${valores.length}`);
		}
		const where = condicoes.length ? "WHERE " + condicoes.join(" AND ") : "";
		const total = (
			await pool.query(`SELECT count(*)::int AS n FROM solicitacoes_edicao s ${where}`, valores)
		).rows[0].n;
		const { rows } = await pool.query(
			`SELECT s.*,u.nome AS solicitante,r.nome AS revisor FROM solicitacoes_edicao s JOIN usuarios u ON u.id=s.solicitado_por LEFT JOIN usuarios r ON r.id=s.revisado_por ${where} ORDER BY s.criado_em DESC,s.id DESC LIMIT 20 OFFSET $${valores.length + 1}`,
			[...valores, (page - 1) * 20],
		);
		res.json({ sucesso: true, dados: rows, total, page, total_paginas: Math.ceil(total / 20) });
	} catch (e) {
		next(e);
	}
}
async function revisar(req, res, next) {
	if (!["aprovar", "negar"].includes(req.body?.decisao))
		return res.status(400).json({ sucesso: false, mensagem: "Decisão inválida." });
	try {
		const resultado = await transacao(async (client) => {
			const inicial = (
				await client.query("SELECT imovel_id FROM solicitacoes_edicao WHERE id=$1", [req.params.id])
			).rows[0];
			if (!inicial) return { status: 404, mensagem: "Pedido não encontrado." };
			const atual = inicial.imovel_id
				? (await client.query("SELECT * FROM imoveis WHERE id=$1 FOR UPDATE", [inicial.imovel_id]))
						.rows[0]
				: null;
			const pedido = (
				await client.query("SELECT * FROM solicitacoes_edicao WHERE id=$1 FOR UPDATE", [
					req.params.id,
				])
			).rows[0];
			if (pedido.status !== "pendente")
				return { status: 409, mensagem: "Este pedido já foi resolvido." };
			if (req.body.decisao === "aprovar") {
				if (!atual) return { status: 409, mensagem: "O imóvel foi excluído. Recuse este pedido." };
				const caracteristicas = (await buscarCaracteristicas(client, atual.id)).map(
					(c) => c.codigo,
				);
				const igual = (a, b) =>
					JSON.stringify(Array.isArray(a) ? [...a].sort() : a) ===
					JSON.stringify(Array.isArray(b) ? [...b].sort() : b);
				if (
					Object.entries(pedido.base).some(
						([campo, valor]) =>
							!igual(
								valor,
								campo === "caracteristicas"
									? caracteristicas
									: campo === "dados_complementares"
										? Object.fromEntries(
												Object.keys(valor).map((k) => [k, atual[campo]?.[k] ?? null]),
											)
										: atual[campo],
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
				const aplicado = await alterar.aplicar(client, atual, validado.dados, req.usuario);
				if (aplicado.status) return aplicado;
			}
			const status = req.body.decisao === "aprovar" ? "aprovada" : "negada";
			await client.query(
				"UPDATE solicitacoes_edicao SET status=$2,revisado_por=$3,revisado_em=now() WHERE id=$1",
				[req.params.id, status, req.usuario.id],
			);
			return { dados: { status } };
		});
		res.status(resultado.status || 200).json({ sucesso: !resultado.status, ...resultado });
	} catch (e) {
		next(e);
	}
}
module.exports = { solicitar, listar, revisar };
