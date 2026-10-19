import * as acessoContatos from "@crm/domain/acesso/acessoContatos";
import { gestao } from "@crm/domain/acesso/acessoImoveis";
import * as acessoImoveis from "@crm/domain/acesso/acessoImoveis";
import * as arquivoSnapshot from "@crm/domain/arquivo/arquivoSnapshot";
import { COLUNAS_ARQUIVO_EVENTO } from "@crm/domain/comum/colunas";
import pool from "@crm/domain/comum/pool";
import transacao from "@crm/domain/comum/transacao";
import { enderecoObrigatorio } from "@crm/domain/imoveis/complementosImovel";
import * as filtrosImoveis from "@crm/domain/imoveis/filtrosImoveis";
import { documentosAplicaveis, TIPOS_DOC } from "@crm/domain/imoveis/qualidadeImovel";
import { validarDadosImovel } from "@crm/domain/imoveis/validacaoImovel";

import { parametro, parametroOpcional } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Imovel, Usuario } from "@crm/domain/comum/tipos";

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
const podeDocumentos = (usuario: Usuario, imovel: Pick<Imovel, "criado_por">) =>
	gestao(usuario) || (usuario.perfil === "corretor" && usuario.id === imovel.criado_por);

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
	} catch (erro) {
		next(erro);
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
			const resultado = await pool.query("SELECT criado_por FROM arquivo_eventos WHERE id=$1", [
				id,
			]);
			if (!resultado.rows[0] || (!gestao(usuario) && resultado.rows[0].criado_por !== usuario.id))
				return res.status(404).json({ sucesso: false, mensagem: "Registro não encontrado." });
			return res.status(409).json({
				sucesso: false,
				mensagem: "O Arquivo é histórico e não pode ser editado. Reabra o cadastro do imóvel.",
			});
		}
		const entrada = req.body || {},
			validacao = validarDadosImovel(entrada.dados, false),
			dados = validacao.dados;
		const erros = [...validacao.erros, ...enderecoObrigatorio(dados, true)];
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
				const resultado = await client.query(
					"SELECT criado_por,visivel_corretores FROM imoveis WHERE id=$1",
					[entrada.imovel_id],
				);
				if (!resultado.rows[0] || !acessoImoveis.podeVer(usuario, resultado.rows[0])) return null;
			}
			// Histórico não publica imóveis nem altera o cadastro físico vinculado.
			delete dados.publicado_site;
			delete dados.publicar_portais;
			delete dados.destaque;

			const detalhes = await arquivoSnapshot.caracteristicas(client, dados.caracteristicas ?? []);
			dados.caracteristicas_detalhes = detalhes;
			if (detalhes.length !== (dados.caracteristicas ?? []).length)
				return { erros: ["Característica não encontrada no catálogo."] };
			return (
				await client.query(
					"INSERT INTO arquivo_eventos(dados,data_evento,origem,criado_por,imovel_id) VALUES($1,$2,$3,$4,$5) RETURNING *",
					[dados, entrada.data_evento, entrada.origem, usuario.id, entrada.imovel_id || null],
				)
			).rows[0];
		});
		if (resultado?.erros) return res.status(400).json({ sucesso: false, erros: resultado.erros });
		if (!resultado)
			return res.status(404).json({ sucesso: false, mensagem: "Registro não encontrado." });
		res.status(id ? 200 : 201).json({ sucesso: true, dados: resultado });
	} catch (erro) {
		next(erro);
	}
}

/** GET /arquivo: lista paginada dos eventos do Arquivo visíveis ao usuário. */
async function listarArquivo(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		// A validação de datas e período abaixo cobre qualquer valor que não seja texto simples.
		const consulta = req.query as Record<string, string | undefined>;
		const filtros = filtrosImoveis.construirFiltros(
			{ ...consulta, status: consulta.status || "todos" },
			true,
			true,
		);
		const periodo = consulta.periodo || "5anos";
		if (!["5anos", "todos", "personalizado"].includes(periodo))
			filtros.erros.push("Período inválido.");
		const datas = ["data_inicio", "data_fim"];
		for (const campo of datas)
			if (
				consulta[campo] &&
				(!/^\d{4}-\d{2}-\d{2}$/.test(consulta[campo]) ||
					!Number.isFinite(Date.parse(consulta[campo])) ||
					new Date(consulta[campo]).toISOString().slice(0, 10) !== consulta[campo])
			)
				filtros.erros.push("Data inválida.");
		if (periodo === "personalizado" && (!consulta.data_inicio || !consulta.data_fim))
			filtros.erros.push("Informe o início e o fim do período.");
		if (
			consulta.data_inicio !== undefined &&
			consulta.data_fim !== undefined &&
			consulta.data_inicio > consulta.data_fim
		)
			filtros.erros.push("O início deve preceder o fim.");
		if (filtros.erros.length) return res.status(400).json({ sucesso: false, erros: filtros.erros });
		let where = filtros.where || "WHERE TRUE";
		const valores = filtros.valores;
		if (!gestao(usuario)) {
			valores.push(usuario.id);
			where += ` AND e.criado_por=$${valores.length}`;
		}
		if (periodo === "5anos")
			where +=
				" AND e.data_evento BETWEEN (CURRENT_DATE - INTERVAL '5 years')::date AND CURRENT_DATE";
		if (periodo === "personalizado") {
			valores.push(consulta.data_inicio, consulta.data_fim);
			where += ` AND e.data_evento BETWEEN $${valores.length - 1}::date AND $${valores.length}::date`;
		}
		const from = `FROM arquivo_eventos e CROSS JOIN LATERAL jsonb_populate_record(NULL::imoveis,e.dados - 'id') i ${where}`;
		const total = Number((await pool.query(`SELECT count(*) ${from}`, valores)).rows[0].count);
		const resultado = await pool.query<EventoListado>(
			`SELECT e.id,e.dados,e.data_evento,e.origem,e.imovel_id ${from} ORDER BY e.data_evento DESC,e.criado_em DESC,e.id LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
			[...valores, filtros.limit, (filtros.page - 1) * filtros.limit],
		);
		res.json({
			sucesso: true,
			dados: resultado.rows.map((evento) => ({
				...evento.dados,
				...evento,
				foto_capa:
					evento.dados.foto_capa ||
					evento.dados.fotos?.find((foto) => foto.is_capa)?.url ||
					evento.dados.fotos?.[0]?.url ||
					null,
			})),
			total,
			page: filtros.page,
			total_paginas: Math.ceil(total / filtros.limit),
		});
	} catch (erro) {
		next(erro);
	}
}

/** GET /arquivo/:id: detalhe de um evento do Arquivo. */
async function buscarArquivo(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const resultado = await pool.query(
			`SELECT ${COLUNAS_ARQUIVO_EVENTO} FROM arquivo_eventos WHERE id=$1`,
			[parametro(req, "id")],
		);
		if (!resultado.rows[0] || (!gestao(usuario) && resultado.rows[0].criado_por !== usuario.id))
			return res.status(404).json({ sucesso: false, mensagem: "Registro não encontrado." });
		res.json({ sucesso: true, dados: resultado.rows[0] });
	} catch (erro) {
		next(erro);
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
		const nomeLimpo = decodificado.replaceAll(/[\r\n\\/]/g, "_").slice(0, 160);
		const id = await transacao(async (client) => {
			const resultado = await client.query(
				"SELECT criado_por FROM imoveis WHERE id=$1 FOR UPDATE",
				[parametro(req, "id")],
			);
			if (!resultado.rows[0] || !podeDocumentos(usuario, resultado.rows[0])) return null;
			const quantidade = await client.query(
				"SELECT count(*)::int n FROM imovel_documentos WHERE imovel_id=$1",
				[parametro(req, "id")],
			);
			if (quantidade.rows[0].n >= 50) return "limite";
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
	} catch (erro) {
		next(erro);
	}
}

/** GET /documentos/:id: entrega o conteúdo de um documento; contratos só para a gestão. */
async function lerDocumento(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const resultado = await pool.query(
			"SELECT d.*,i.criado_por AS dono FROM imovel_documentos d JOIN imoveis i ON i.id=d.imovel_id WHERE d.id=$1",
			[parametro(req, "id")],
		);
		const documento = resultado.rows[0];
		if (!documento || !podeDocumentos(usuario, { criado_por: documento.dono }))
			return res.status(404).json({ sucesso: false, mensagem: "Documento não encontrado." });
		if (documento.tipo === "contrato" && !gestao(usuario))
			return res
				.status(403)
				.json({ sucesso: false, mensagem: "Download de contrato restrito à gestão." });
		res.set({
			"Content-Type": "application/pdf",
			"Content-Disposition": `attachment; filename="documento.pdf"; filename*=UTF-8''${encodeURIComponent(documento.nome)}`,
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "sandbox; default-src 'none'",
		});
		res.send(documento.conteudo);
	} catch (erro) {
		next(erro);
	}
}

/** DELETE /documentos/:id: remove um documento do imóvel. */
async function removerDocumento(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const removido = await transacao(async (client) => {
			const resultado = await client.query(
				"SELECT d.id,i.criado_por FROM imovel_documentos d JOIN imoveis i ON i.id=d.imovel_id WHERE d.id=$1 FOR UPDATE OF i",
				[parametro(req, "id")],
			);
			if (!resultado.rows[0] || !podeDocumentos(usuario, resultado.rows[0])) return false;
			await client.query("DELETE FROM imovel_documentos WHERE id=$1", [parametro(req, "id")]);
			return true;
		});
		res.status(removido ? 200 : 404).json({
			sucesso: removido,
			mensagem: removido ? "Documento removido." : "Documento não encontrado.",
		});
	} catch (erro) {
		next(erro);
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
