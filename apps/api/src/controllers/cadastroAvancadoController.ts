import pool from "../db/pool";
import transacao from "../db/transacao";
import * as acessoContatos from "../services/acessoContatos";
import { gestao } from "../services/acessoImoveis";
import * as acessoImoveis from "../services/acessoImoveis";
import * as arquivoSnapshot from "../services/arquivoSnapshot";
import { enderecoObrigatorio } from "../services/complementosImovel";
import * as filtrosImoveis from "../services/filtrosImoveis";
import { documentosAplicaveis, TIPOS_DOC } from "../services/qualidadeImovel";
import { validarDadosImovel } from "../validacoes/imovel";
import { parametro, parametroOpcional } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Imovel, Usuario } from "../tipos";

interface EventoListado {
	id: string;
	dados: {
		foto_capa?: string | null;
		fotos?: { url: string; is_capa?: boolean }[];
	};
	data_evento: string;
	origem: string;
	imovel_id: string | null;
}
const podeDocumentos = (u: Usuario, i: Pick<Imovel, "criado_por">) =>
	gestao(u) || (u.perfil === "corretor" && u.id === i.criado_por);

/** GET /opcoes-cadastro: opções dos seletores do cadastro (responsáveis ativos e imóveis acessíveis). */
async function opcoes(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const contatos = { rows: await contatosDisponiveis(usuario) };
		const usuarios = await pool.query(
			"SELECT id,nome FROM usuarios WHERE ativo=TRUE AND perfil IN ('administrador','gerente','corretor') ORDER BY nome",
		);
		const valores: unknown[] = [];
		const where = acessoImoveis.filtrarConsulta("WHERE TRUE", valores, usuario);
		const imoveis = await pool.query(
			`SELECT i.id,i.titulo,i.tipo_imovel,i.codigo_referencia,EXISTS(SELECT 1 FROM contratos c WHERE c.imovel_id=i.id AND c.excluido_em IS NULL) possui_contrato FROM imoveis i ${where} ORDER BY i.codigo_referencia`,
			valores,
		);
		res.json({
			sucesso: true,
			contatos: contatos.rows,
			usuarios: usuarios.rows,
			imoveis: imoveis.rows,
			cota_destaque: null,
		});
	} catch (e) {
		next(e);
	}
}
async function contatosDisponiveis(usuario: Usuario) {
	return (
		await pool.query(
			`SELECT c.id,c.nome,c.telefone,c.email,c.conjuge_nome,c.tipo_pessoa,EXISTS(SELECT 1 FROM contato_conjuges cj WHERE cj.contato_id=c.id) possui_conjuge FROM contatos c WHERE ${acessoContatos.filtro(usuario)} ORDER BY c.nome`,
			gestao(usuario) ? [] : [usuario.id],
		)
	).rows;
}

/** POST /arquivo e PUT /arquivo/:id: cria ou edita um evento do Arquivo. */
async function salvarArquivo(req: Request, res: Response, next: NextFunction) {
	const id = parametroOpcional(req, "id");
	const usuario = usuarioDe(req);
	try {
		if (id) {
			const r = await pool.query("SELECT criado_por FROM arquivo_eventos WHERE id=$1", [id]);
			if (!r.rows[0] || (!gestao(usuario) && r.rows[0].criado_por !== usuario.id))
				return res.status(404).json({ sucesso: false, mensagem: "Registro não encontrado." });
			return res.status(409).json({
				sucesso: false,
				mensagem: "O Arquivo é histórico e não pode ser editado. Reabra o cadastro do imóvel.",
			});
		}
		const entrada = req.body || {},
			validacao = validarDadosImovel(entrada.dados, false),
			d = validacao.dados;
		const erros = [...validacao.erros, ...enderecoObrigatorio(d, true)];
		if (
			!/^\d{4}-\d{2}-\d{2}$/.test(entrada.data_evento || "") ||
			!Number.isFinite(Date.parse(entrada.data_evento)) ||
			new Date(entrada.data_evento).toISOString().slice(0, 10) !== entrada.data_evento
		)
			erros.push("Informe uma data válida do evento.");
		if (!["imobiliaria", "concorrente", "externo"].includes(entrada.origem))
			erros.push("Informe a origem do evento.");
		if (entrada.imovel_id && !/^[0-9a-f-]{36}$/i.test(entrada.imovel_id))
			erros.push("Imóvel vinculado inválido.");
		if (erros.length) return res.status(400).json({ sucesso: false, erros });
		const resultado = await transacao(async (client) => {
			if (entrada.imovel_id) {
				const r = await client.query("SELECT * FROM imoveis WHERE id=$1", [entrada.imovel_id]);
				if (!r.rows[0] || !acessoImoveis.podeVer(usuario, r.rows[0])) return null;
			}
			// Histórico não publica imóveis nem altera o cadastro físico vinculado.
			delete d.publicado_site;
			delete d.publicar_portais;
			delete d.destaque;

			const detalhes = await arquivoSnapshot.caracteristicas(client, d.caracteristicas ?? []);
			d.caracteristicas_detalhes = detalhes;
			if (detalhes.length !== (d.caracteristicas ?? []).length)
				return { erros: ["Característica não encontrada no catálogo."] };
			return (
				await client.query(
					"INSERT INTO arquivo_eventos(dados,data_evento,origem,criado_por,imovel_id) VALUES($1,$2,$3,$4,$5) RETURNING *",
					[d, entrada.data_evento, entrada.origem, usuario.id, entrada.imovel_id || null],
				)
			).rows[0];
		});
		if (resultado?.erros) return res.status(400).json({ sucesso: false, erros: resultado.erros });
		if (!resultado)
			return res.status(404).json({ sucesso: false, mensagem: "Registro não encontrado." });
		res.status(id ? 200 : 201).json({ sucesso: true, dados: resultado });
	} catch (e) {
		next(e);
	}
}

/** GET /arquivo: lista paginada dos eventos do Arquivo visíveis ao usuário. */
async function listarArquivo(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		// A validação de datas e período abaixo cobre qualquer valor que não seja texto simples.
		const q = req.query as Record<string, string | undefined>;
		const f = filtrosImoveis.construirFiltros({ ...q, status: q.status || "todos" }, true, true);
		const periodo = q.periodo || "5anos";
		if (!["5anos", "todos", "personalizado"].includes(periodo)) f.erros.push("Período inválido.");
		const datas = ["data_inicio", "data_fim"];
		for (const campo of datas)
			if (
				q[campo] &&
				(!/^\d{4}-\d{2}-\d{2}$/.test(q[campo]) ||
					!Number.isFinite(Date.parse(q[campo])) ||
					new Date(q[campo]).toISOString().slice(0, 10) !== q[campo])
			)
				f.erros.push("Data inválida.");
		if (periodo === "personalizado" && (!q.data_inicio || !q.data_fim))
			f.erros.push("Informe o início e o fim do período.");
		if (q.data_inicio !== undefined && q.data_fim !== undefined && q.data_inicio > q.data_fim)
			f.erros.push("O início deve preceder o fim.");
		if (f.erros.length) return res.status(400).json({ sucesso: false, erros: f.erros });
		let where = f.where || "WHERE TRUE";
		const valores = f.valores;
		if (!gestao(usuario)) {
			valores.push(usuario.id);
			where += ` AND e.criado_por=$${valores.length}`;
		}
		if (periodo === "5anos")
			where +=
				" AND e.data_evento BETWEEN (CURRENT_DATE - INTERVAL '5 years')::date AND CURRENT_DATE";
		if (periodo === "personalizado") {
			valores.push(q.data_inicio, q.data_fim);
			where += ` AND e.data_evento BETWEEN $${valores.length - 1}::date AND $${valores.length}::date`;
		}
		const from = `FROM arquivo_eventos e CROSS JOIN LATERAL jsonb_populate_record(NULL::imoveis,e.dados - 'id') i ${where}`;
		const total = Number((await pool.query(`SELECT count(*) ${from}`, valores)).rows[0].count);
		const r = await pool.query<EventoListado>(
			`SELECT e.id,e.dados,e.data_evento,e.origem,e.imovel_id ${from} ORDER BY e.data_evento DESC,e.criado_em DESC,e.id LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
			[...valores, f.limit, (f.page - 1) * f.limit],
		);
		res.json({
			sucesso: true,
			dados: r.rows.map((e) => ({
				...e.dados,
				...e,
				foto_capa:
					e.dados.foto_capa ||
					e.dados.fotos?.find((f) => f.is_capa)?.url ||
					e.dados.fotos?.[0]?.url ||
					null,
			})),
			total,
			page: f.page,
			total_paginas: Math.ceil(total / f.limit),
		});
	} catch (e) {
		next(e);
	}
}

/** GET /arquivo/:id: detalhe de um evento do Arquivo. */
async function buscarArquivo(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const r = await pool.query("SELECT * FROM arquivo_eventos WHERE id=$1", [parametro(req, "id")]);
		if (!r.rows[0] || (!gestao(usuario) && r.rows[0].criado_por !== usuario.id))
			return res.status(404).json({ sucesso: false, mensagem: "Registro não encontrado." });
		res.json({ sucesso: true, dados: r.rows[0] });
	} catch (e) {
		next(e);
	}
}

/** POST /imoveis/:id/documentos: anexa um documento ao imóvel. */
async function anexar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const tipo = req.query.tipo,
			nome = String(req.get("x-file-name") || "Documento.pdf");
		if (
			typeof tipo !== "string" ||
			!Object.hasOwn(TIPOS_DOC, tipo) ||
			!Buffer.isBuffer(req.body) ||
			req.body.length > 10485760 ||
			req.body.subarray(0, 5).toString() !== "%PDF-"
		)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Envie um PDF de até 10 MB e um tipo válido." });
		let decodificado;
		try {
			decodificado = decodeURIComponent(nome);
		} catch {
			return res.status(400).json({ sucesso: false, mensagem: "Nome de arquivo inválido." });
		}
		const nomeLimpo = decodificado.replace(/[\r\n\\/]/g, "_").slice(0, 160);
		const id = await transacao(async (client) => {
			const r = await client.query("SELECT * FROM imoveis WHERE id=$1 FOR UPDATE", [
				parametro(req, "id"),
			]);
			if (!r.rows[0] || !podeDocumentos(usuario, r.rows[0])) return null;
			const qtd = await client.query(
				"SELECT count(*)::int n FROM imovel_documentos WHERE imovel_id=$1",
				[parametro(req, "id")],
			);
			if (qtd.rows[0].n >= 50) return "limite";
			return (
				await client.query(
					"INSERT INTO imovel_documentos(imovel_id,tipo,nome,conteudo,criado_por) VALUES($1,$2,$3,$4,$5) RETURNING id",
					[parametro(req, "id"), tipo, nomeLimpo, req.body, usuario.id],
				)
			).rows[0].id;
		});
		if (!id)
			return res
				.status(404)
				.json({ sucesso: false, mensagem: "Imóvel não encontrado ou sem acesso documental." });
		if (id === "limite")
			return res
				.status(409)
				.json({ sucesso: false, mensagem: "Limite de 50 documentos por imóvel." });
		res.status(201).json({ sucesso: true, dados: { id } });
	} catch (e) {
		next(e);
	}
}

/** GET /documentos/:id: entrega o conteúdo de um documento; contratos só para a gestão. */
async function lerDocumento(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const r = await pool.query(
			"SELECT d.*,i.criado_por AS dono FROM imovel_documentos d JOIN imoveis i ON i.id=d.imovel_id WHERE d.id=$1",
			[parametro(req, "id")],
		);
		const d = r.rows[0];
		if (!d || !podeDocumentos(usuario, { criado_por: d.dono }))
			return res.status(404).json({ sucesso: false, mensagem: "Documento não encontrado." });
		if (d.tipo === "contrato" && !gestao(usuario))
			return res
				.status(403)
				.json({ sucesso: false, mensagem: "Download de contrato restrito à gestão." });
		res.set({
			"Content-Type": "application/pdf",
			"Content-Disposition": `attachment; filename="documento.pdf"; filename*=UTF-8''${encodeURIComponent(d.nome)}`,
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "sandbox; default-src 'none'",
		});
		res.send(d.conteudo);
	} catch (e) {
		next(e);
	}
}

/** DELETE /documentos/:id: remove um documento do imóvel. */
async function removerDocumento(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const n = await transacao(async (client) => {
			const r = await client.query(
				"SELECT d.id,i.criado_por FROM imovel_documentos d JOIN imoveis i ON i.id=d.imovel_id WHERE d.id=$1 FOR UPDATE OF i",
				[parametro(req, "id")],
			);
			if (!r.rows[0] || !podeDocumentos(usuario, r.rows[0])) return false;
			await client.query("DELETE FROM imovel_documentos WHERE id=$1", [parametro(req, "id")]);
			return true;
		});
		res
			.status(n ? 200 : 404)
			.json({ sucesso: n, mensagem: n ? "Documento removido." : "Documento não encontrado." });
	} catch (e) {
		next(e);
	}
}
export {
	opcoes,
	salvarArquivo,
	listarArquivo,
	buscarArquivo,
	anexar,
	lerDocumento,
	removerDocumento,
	podeDocumentos,
	documentosAplicaveis,
};
