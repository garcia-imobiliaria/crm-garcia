import jwt from "jsonwebtoken";

import { ErroDominio } from "@crm/domain/src/comum/erros";
import * as usuarios from "@crm/domain/src/usuarios/servico";

import { segredoJwt } from "../configuracao";
import { parametro } from "../validacoes/parametros";

import { comoErro, tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * Responde um erro de domínio; credenciais inválidas levam a lista de mensagens do formulário.
 *
 * @param erro - Erro capturado.
 * @param res - Resposta HTTP.
 *
 * @returns Verdadeiro quando o erro era de domínio e já foi respondido.
 */
function respondeuErroDeDominio(erro: unknown, res: Response): boolean {
	if (erro instanceof usuarios.ErroCredenciais) {
		res.status(erro.status).json({ sucesso: false, erros: erro.erros });
		return true;
	}
	if (erro instanceof ErroDominio) {
		res.status(erro.status).json({ sucesso: false, mensagem: erro.message });
		return true;
	}
	return false;
}

/**
 * POST /usuarios: convida um usuário por e-mail (somente administradores).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
async function criarUsuario(req: Request, res: Response) {
	try {
		const dados = await usuarios.criarUsuario(usuarioDe(req), req.body);
		res.status(201).json({ sucesso: true, dados });
	} catch (erro) {
		if (respondeuErroDeDominio(erro, res)) return;
		const { code, name } = comoErro(erro);
		console.error("Erro ao criar usuário:", code ?? name);
		res.status(500).json({ sucesso: false, mensagem: "Erro ao criar usuário." });
	}
}

/**
 * POST /login: autentica e emite o JWT com a versão atual da sessão.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
async function login(req: Request, res: Response) {
	try {
		const sessao = await usuarios.autenticar(req.body);
		if (!sessao) {
			res.status(401).json({ sucesso: false, mensagem: "E-mail ou senha incorretos." });
			return;
		}
		const token = jwt.sign(
			{ id: sessao.usuario.id, perfil: sessao.usuario.perfil, versao_sessao: sessao.versao_sessao },
			segredoJwt(),
			{ expiresIn: "8h" }, // um turno de trabalho
		);
		res.json({ sucesso: true, token, usuario: sessao.usuario });
	} catch (erro) {
		if (respondeuErroDeDominio(erro, res)) return;
		const { code, name } = comoErro(erro);
		console.error("Erro ao fazer login:", code ?? name);
		res.status(500).json({ sucesso: false, mensagem: "Erro ao fazer login." });
	}
}

/**
 * GET /usuarios: todas as contas, para o administrador.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados.
 */
async function listarUsuarios(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({ sucesso: true, dados: await usuarios.listarUsuarios(usuarioDe(req)) });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * PUT /usuarios/:id: altera nome, perfil e situação de uma conta (somente administradores).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados.
 */
async function alterarUsuario(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await usuarios.alterarUsuario(usuarioDe(req), parametro(req, "id"), req.body);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /usuarios/:id/convite: reenvia o convite de uma conta pendente (somente administradores).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados.
 */
async function reenviarConvite(req: Request, res: Response, next: NextFunction) {
	try {
		await usuarios.reenviarConvite(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, mensagem: "Convite reenviado. O link anterior deixou de valer." });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * DELETE /usuarios/:id/convite: cancela um convite pendente e apaga a conta (somente administradores).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados.
 */
async function cancelarConvite(req: Request, res: Response, next: NextFunction) {
	try {
		await usuarios.cancelarConvite(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, mensagem: "Convite cancelado." });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /usuarios/:id/nova-senha: envia a um colega o link para criar outra senha (somente administradores).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados.
 */
async function enviarNovaSenha(req: Request, res: Response, next: NextFunction) {
	try {
		await usuarios.enviarNovaSenha(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, mensagem: "Link enviado. Ele vale por 30 minutos." });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

export {
	alterarUsuario,
	cancelarConvite,
	criarUsuario,
	enviarNovaSenha,
	listarUsuarios,
	login,
	reenviarConvite,
};
