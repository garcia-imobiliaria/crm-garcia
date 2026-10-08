const { randomBytes } = require("node:crypto");
const pool = require("../db/pool");
const transacao = require("../db/transacao");
const acesso = require("../services/acessoImoveis");
const { construirFiltros } = require("../services/filtrosImoveis");
const {
	buscarCaracteristicas,
	validarCaracteristicas,
	salvarCaracteristicas,
} = require("../services/caracteristicas");

async function criarImovel(req, res, next) {
	try {
		const imovel = await transacao(async (client) => {
			const { fotos = [], caracteristicas = [], ...dados } = req.body;
			const erros = [
				...(await validarCaracteristicas(client, caracteristicas, dados)),
				...(await require("../services/complementosImovel").validarVinculos(
					client,
					dados.dados_complementares,
				)),
				...(await require("../services/contatosVinculados").validar(
					client,
					dados.dados_complementares,
					req.usuario,
				)),
			];
			dados.meta_descricao_site = require("../services/complementosImovel").metaDescricao(dados);
			if (erros.length) return { erros };
			dados.codigo_referencia = `IMV-${randomBytes(8).toString("hex").toUpperCase()}`;
			dados.criado_por = req.usuario.id;
			dados.ativo = dados.status !== "inativo";
			const colunas = Object.keys(dados);
			const { rows } = await client.query(
				`INSERT INTO imoveis (${colunas.join(", ")}) VALUES (${colunas.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING *`,
				Object.values(dados),
			);
			for (let i = 0; i < fotos.length; i++) {
				await client.query(
					"INSERT INTO imovel_fotos (imovel_id, url, ordem, is_capa) VALUES ($1, $2, $3, $4)",
					[rows[0].id, fotos[i], i, i === 0],
				);
			}
			await salvarCaracteristicas(client, rows[0].id, caracteristicas);
			await require("../services/contatosVinculados").salvar(
				client,
				rows[0].id,
				dados.dados_complementares,
			);
			return { ...rows[0], caracteristicas };
		});
		if (imovel.erros) return res.status(400).json({ sucesso: false, erros: imovel.erros });
		return res.status(201).json({ sucesso: true, dados: imovel });
	} catch (erro) {
		return next(erro);
	}
}

async function listarImoveis(req, res, next) {
	try {
		const {
			where: filtro,
			valores,
			erros,
			page,
			limit,
			caracteristicas,
			localizado,
		} = construirFiltros(req.query, req.usuario.perfil !== "marketing");
		const where = acesso.filtrarConsulta(filtro, valores, req.usuario);
		if (erros.length) return res.status(400).json({ sucesso: false, erros });
		if (caracteristicas.length) {
			const catalogo = await pool.query(
				"SELECT codigo FROM caracteristicas WHERE codigo = ANY($1::text[])",
				[caracteristicas],
			);
			if (catalogo.rows.length !== caracteristicas.length)
				return res
					.status(400)
					.json({ sucesso: false, erros: ["Característica não encontrada no catálogo."] });
		}
		const { rows: contagem } = await pool.query(
			`SELECT count(*)::int AS total, count(*) FILTER (WHERE ${localizado})::int AS com_localizacao FROM imoveis i ${where}`,
			valores,
		);
		const { rows } = await pool.query(
			`
      SELECT i.*, (SELECT url FROM imovel_fotos f WHERE f.imovel_id = i.id ORDER BY f.is_capa DESC, f.ordem, f.id LIMIT 1) AS foto_capa
      FROM imoveis i ${where} ORDER BY i.criado_em DESC, i.id DESC
      LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
			[...valores, limit, (page - 1) * limit],
		);
		return res.json({
			sucesso: true,
			dados: rows.map((i) => acesso.apresentar(i, req.usuario)),
			page,
			limit,
			total: contagem[0].total,
			total_paginas: Math.ceil(contagem[0].total / limit),
			localizacao: {
				com: contagem[0].com_localizacao,
				sem: contagem[0].total - contagem[0].com_localizacao,
			},
		});
	} catch (erro) {
		return next(erro);
	}
}

async function buscarImovel(req, res, next) {
	try {
		const { id } = req.params;
		const { rows } = await pool.query("SELECT * FROM imoveis WHERE id = $1", [id]);
		if (!rows[0] || !acesso.podeVer(req.usuario, rows[0]))
			return res.status(404).json({ sucesso: false, mensagem: "Imóvel não encontrado." });
		const { rows: fotos } = await pool.query(
			"SELECT id, url, ordem, is_capa, titulo FROM imovel_fotos WHERE imovel_id = $1 ORDER BY is_capa DESC, ordem, id",
			[id],
		);
		const caracteristicas = await buscarCaracteristicas(pool, id);
		const historico = await pool.query(
			"SELECT campos, criado_em FROM imovel_historico WHERE imovel_id=$1 ORDER BY criado_em DESC LIMIT 50",
			[id],
		);
		const proprietarios =
			acesso.gestao(req.usuario) || rows[0].criado_por === req.usuario.id
				? (
						await pool.query(
							"SELECT c.id, c.nome, ip.percentual FROM imovel_proprietarios ip JOIN contatos c ON c.id=ip.contato_id WHERE ip.imovel_id=$1",
							[id],
						)
					).rows
				: [];
		rows[0].historico = historico.rows;
		rows[0].proprietarios = proprietarios;
		await require("../services/fichaCompleta").completar(
			pool,
			rows[0],
			req.usuario,
			fotos,
			caracteristicas.map((c) => c.codigo),
		);
		return res.json({
			sucesso: true,
			dados: acesso.apresentar(
				{
					...rows[0],
					fotos,
					caracteristicas: caracteristicas.map((c) => c.codigo),
					caracteristicas_detalhes: caracteristicas,
				},
				req.usuario,
			),
		});
	} catch (erro) {
		return next(erro);
	}
}

async function atualizarImovel(req, res, next) {
	try {
		const resultado = await transacao(async (client) => {
			const { rows } = await client.query("SELECT * FROM imoveis WHERE id=$1 FOR UPDATE", [
				req.params.id,
			]);
			const atual = rows[0];
			if (!atual || !acesso.podeVer(req.usuario, atual))
				return { status: 404, mensagem: "Imóvel não encontrado." };
			if (req.usuario.perfil === "corretor" && atual.criado_por !== req.usuario.id)
				return require("./edicaoController").solicitar(client, atual, req);
			return require("../services/alterarImovel").aplicar(client, atual, req.body, req.usuario);
		});
		return res
			.status(resultado.status || (resultado.pendente ? 202 : 200))
			.json({ sucesso: !resultado.status, ...resultado });
	} catch (erro) {
		return next(erro);
	}
}

async function removerImovel(req, res, next) {
	try {
		const removido = await transacao(async (client) => {
			const { rows } = await client.query("SELECT id FROM imoveis WHERE id = $1 FOR UPDATE", [
				req.params.id,
			]);
			if (!rows[0]) return false;
			await client.query(
				"UPDATE solicitacoes_exclusao SET status = 'aprovada', revisado_por = $2, revisado_em = now() WHERE imovel_id = $1 AND status = 'pendente'",
				[req.params.id, req.usuario.id],
			);
			await client.query("DELETE FROM imoveis WHERE id = $1", [req.params.id]);
			return true;
		});
		if (!removido)
			return res.status(404).json({ sucesso: false, mensagem: "Imóvel não encontrado." });
		return res.status(204).send();
	} catch (erro) {
		return next(erro);
	}
}
module.exports = { criarImovel, listarImoveis, buscarImovel, atualizarImovel, removerImovel };
