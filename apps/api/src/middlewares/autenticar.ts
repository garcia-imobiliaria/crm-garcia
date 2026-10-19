import jwt from "jsonwebtoken";

import pool from "@crm/domain/comum/pool";

import { segredoJwt } from "../configuracao";

import type { NextFunction, Request, Response } from "express";

import type { Usuario } from "@crm/domain/comum/tipos";

/** Valida o Bearer JWT e anexa `req.usuario`; rejeita contas inativas e sessões revogadas pela versão da sessão. */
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
		const { rows } = await pool.query<Usuario & { versao_sessao: number }>(
			"SELECT id, nome, email, perfil, versao_sessao FROM usuarios WHERE id = $1 AND ativo = TRUE",
			[dados.id],
		);
		const [registro] = rows;
		if (registro?.versao_sessao !== (dados.versao_sessao ?? 0) || !registro)
			return res
				.status(401)
				.json({ sucesso: false, mensagem: "Sessão inválida ou expirada. Entre novamente." });
		const { versao_sessao, ...usuario } = registro;
		req.usuario = usuario;
		next();
		return;
	} catch (erro) {
		next(erro);
		return;
	}
}
export default autenticar;
