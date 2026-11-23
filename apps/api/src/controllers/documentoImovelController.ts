import * as documentos from "@crm/domain/src/imoveis/documentos";

import { parametro } from "../validacoes/parametros";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * POST /imoveis/:id/documentos?tipo=: anexa um PDF ao imóvel. O nome do arquivo vem em
 * `X-File-Name`, codificado como componente de URL.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function anexar(req: Request, res: Response, next: NextFunction) {
	try {
		const id = await documentos.anexarDocumento(usuarioDe(req), parametro(req, "id"), {
			conteudo: req.body,
			tipo: req.query.tipo,
			nome: req.get("x-file-name"),
		});
		res.status(201).json({ sucesso: true, dados: { id } });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /documentos/:id: baixa o documento; contratos só para a gestão.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function ler(req: Request, res: Response, next: NextFunction) {
	try {
		const documento = await documentos.lerDocumento(usuarioDe(req), parametro(req, "id"));
		res.set({
			"Content-Type": "application/pdf",
			"Content-Disposition": `attachment; filename="documento.pdf"; filename*=UTF-8''${encodeURIComponent(documento.nome)}`,
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "sandbox; default-src 'none'",
		});
		res.send(documento.conteudo);
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * DELETE /documentos/:id: remove um documento do imóvel.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function remover(req: Request, res: Response, next: NextFunction) {
	try {
		await documentos.removerDocumento(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, mensagem: "Documento removido." });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

export { anexar, ler, remover };
