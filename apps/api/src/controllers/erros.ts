import { ErroDominio } from "@crm/domain/src/comum/erros";

import type { NextFunction, Request, Response } from "express";

import type { Usuario } from "@crm/domain/src/comum/tipos";

/** Campos de erro do PostgreSQL e do Node que os controllers inspecionam. */
export interface ErroComCodigo {
	code?: string;
	name?: string;
	constraint?: string;
	type?: string;
}

/** Interpreta o valor capturado em um `catch` como erro com código, sem lançar. */
export function comoErro(erro: unknown): ErroComCodigo {
	return typeof erro === "object" && erro !== null ? erro : {};
}

/** Usuário autenticado da requisição; as rotas protegidas passam por `autenticar` antes. */
export function usuarioDe(req: Request): Usuario {
	if (!req.usuario) throw new Error("Requisição sem usuário autenticado.");
	return req.usuario;
}

/**
 * Responde um erro de domínio com o status, a mensagem, os campos e a lista de problemas; qualquer outro vai ao tratador
 * do Express.
 *
 * @param erro - Erro capturado.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados.
 */
export function tratarErroDominio(erro: unknown, res: Response, next: NextFunction) {
	if (erro instanceof ErroDominio) {
		res.status(erro.status).json({
			sucesso: false,
			mensagem: erro.message,
			...(erro.campos ? { campos: erro.campos } : {}),
			...(erro.erros ? { erros: erro.erros } : {}),
			...(erro.contatoExistente ? { contato_existente: erro.contatoExistente } : {}),
			...(erro.contratoExistente ? { contrato_existente: erro.contratoExistente } : {}),
		});
		return;
	}
	next(erro);
}
