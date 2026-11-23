import jwt from "jsonwebtoken";

import { contaDaSessao } from "@crm/domain/src/usuarios/servico";

import { segredoJwt } from "../configuracao";

import type { NextFunction, Request, Response } from "express";

/**
 * Valida o Bearer JWT e anexa `req.usuario`; rejeita contas inativas e sessões revogadas pela
 * versão da sessão.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Segue para a rota, ou leva erros inesperados ao tratador do Express.
 *
 * @returns A resposta de erro enviada, ou nada quando a requisição segue.
 */
async function autenticar(req: Request, res: Response, next: NextFunction) {
	const cabecalho = req.headers.authorization;
	if (typeof cabecalho !== "string" || !/^Bearer \S+$/i.test(cabecalho)) {
		return res.status(401).json({ sucesso: false, mensagem: "Faça login para continuar." });
	}
	let dados: { id: string; versao_sessao?: number };
	try {
		const decodificado = jwt.verify(cabecalho.split(" ")[1] ?? "", segredoJwt(), {
			algorithms: ["HS256"],
		});
		if (
			typeof decodificado !== "object" ||
			!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(decodificado.id)
		)
			throw new Error("Token inválido");
		dados = decodificado as typeof dados;
	} catch {
		return res
			.status(401)
			.json({ sucesso: false, mensagem: "Sessão inválida ou expirada. Entre novamente." });
	}
	try {
		// O perfil atual e a desativação passam a valer mesmo para tokens já emitidos.
		const usuario = await contaDaSessao(dados.id, dados.versao_sessao ?? 0);
		if (!usuario)
			return res
				.status(401)
				.json({ sucesso: false, mensagem: "Sessão inválida ou expirada. Entre novamente." });
		req.usuario = usuario;
		next();
		return;
	} catch (erro) {
		next(erro);
		return;
	}
}
export default autenticar;
