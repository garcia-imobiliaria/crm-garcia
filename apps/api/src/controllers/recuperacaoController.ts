import * as usuarios from "@crm/domain/src/usuarios/servico";

import { tratarErroDominio } from "./erros";

import type { NextFunction, Request, Response } from "express";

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
		tratarErroDominio(erro, res, next);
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
		tratarErroDominio(erro, res, next);
	}
}

export { solicitar, redefinir };
