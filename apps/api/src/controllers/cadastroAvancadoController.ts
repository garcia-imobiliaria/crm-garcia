import * as acessoContatos from "@crm/domain/acesso/acessoContatos";
import { gestao } from "@crm/domain/acesso/acessoImoveis";
import * as acessoImoveis from "@crm/domain/acesso/acessoImoveis";
import pool from "@crm/domain/comum/pool";
import transacao from "@crm/domain/comum/transacao";
import { documentosAplicaveis, TIPOS_DOC } from "@crm/domain/imoveis/qualidadeImovel";

import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Imovel, Usuario } from "@crm/domain/comum/tipos";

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
export { opcoes, anexar, lerDocumento, removerDocumento, podeDocumentos, documentosAplicaveis };
