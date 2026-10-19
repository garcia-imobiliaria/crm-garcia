import { ErroDominio } from "@crm/domain/comum/erros";
import * as usuarios from "@crm/domain/usuarios/servico";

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
 * POST /esqueci-senha: envia um link de recuperação sem revelar se o e-mail tem conta.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function solicitar(req: Request, res: Response, next: NextFunction) {
	try {
		const corpo: Record<string, unknown> =
			typeof req.body === "object" && req.body !== null ? { ...req.body } : {};
		await usuarios.solicitarRecuperacao(corpo.email);
		res.json({ sucesso: true, mensagem: usuarios.RESPOSTA_RECUPERACAO });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * POST /redefinir-senha: troca a senha com um token de uso único e invalida as sessões anteriores.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function redefinir(req: Request, res: Response, next: NextFunction) {
	try {
		await usuarios.redefinirSenha(req.body);
		res.json({ sucesso: true, mensagem: "Senha alterada. Entre com sua nova senha." });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

export { solicitar, redefinir };
