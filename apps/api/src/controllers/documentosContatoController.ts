import { ErroDominio } from "@crm/domain/comum/erros";
import * as documentos from "@crm/domain/contatos/documentos";

import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * Responde um erro de domínio com o status e a mensagem; qualquer outro vai ao tratador do Express.
 *
 * @param erro - Erro capturado.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados.
 */
function tratar(erro: unknown, res: Response, next: NextFunction) {
	if (erro instanceof ErroDominio) {
		res.status(erro.status).json({ sucesso: false, mensagem: erro.message });
		return;
	}
	next(erro);
}

/**
 * Tipo MIME declarado na requisição, sem parâmetros.
 *
 * @param req - Requisição HTTP.
 *
 * @returns O tipo em minúsculas, ou texto vazio.
 */
const mimeDe = (req: Request) => req.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";

/**
 * GET /contatos/:id/documentos: documentos do contato, sem o conteúdo.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function listar(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await documentos.listarDocumentos(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * POST /contatos/:id/documentos?tipo=: anexa um PDF ou imagem. O nome do arquivo vem em
 * `X-File-Name`, codificado como componente de URL.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function enviar(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await documentos.anexarDocumento(usuarioDe(req), parametro(req, "id"), {
			mime: mimeDe(req),
			conteudo: req.body,
			nome: req.get("x-file-name"),
			tipo: req.query.tipo,
		});
		res.status(201).json({ sucesso: true, dados });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * GET /contatos/:id/documentos/:documentoId: baixa o documento, ou o abre no navegador com
 * `?visualizar=1`.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function ler(req: Request, res: Response, next: NextFunction) {
	try {
		const arquivo = await documentos.lerDocumento(
			usuarioDe(req),
			parametro(req, "id"),
			parametro(req, "documentoId"),
		);
		res.set({
			"Content-Type": arquivo.mime,
			"Content-Disposition": `${req.query.visualizar === "1" ? "inline" : "attachment"}; filename="documento"; filename*=UTF-8''${encodeURIComponent(arquivo.nome).replaceAll("'", "%27")}`,
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "default-src 'none'; sandbox",
		});
		res.send(arquivo.conteudo);
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * DELETE /contatos/:id/documentos/:documentoId: exclui o documento.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function remover(req: Request, res: Response, next: NextFunction) {
	try {
		await documentos.removerDocumento(
			usuarioDe(req),
			parametro(req, "id"),
			parametro(req, "documentoId"),
		);
		res.json({ sucesso: true });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * GET /contatos/:id/foto: a foto do contato.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function lerFoto(req: Request, res: Response, next: NextFunction) {
	try {
		const foto = await documentos.lerFoto(usuarioDe(req), parametro(req, "id"));
		res.set({
			"Content-Type": foto.mime,
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
		});
		res.send(foto.conteudo);
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * PUT /contatos/:id/foto: grava ou troca a foto.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function enviarFoto(req: Request, res: Response, next: NextFunction) {
	try {
		await documentos.gravarFoto(usuarioDe(req), parametro(req, "id"), {
			mime: mimeDe(req),
			conteudo: req.body,
		});
		res.json({ sucesso: true });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * DELETE /contatos/:id/foto: remove a foto do contato.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function removerFoto(req: Request, res: Response, next: NextFunction) {
	try {
		await documentos.removerFoto(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

export { listar, enviar, ler, remover, lerFoto, enviarFoto, removerFoto };
