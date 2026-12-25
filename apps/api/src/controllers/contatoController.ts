import * as contatos from "@crm/domain/src/contatos/servico";

import { parametro, parametroOpcional } from "../validacoes/parametros";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * GET /contatos: busca paginada de contatos acessíveis ao usuário.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function listar(req: Request, res: Response, next: NextFunction) {
	try {
		const pagina = await contatos.listarContatos(usuarioDe(req), req.query);
		res.json({ sucesso: true, ...pagina });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /contatos/:id: ficha do contato com vínculos, histórico e vínculos pessoais.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function detalhe(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await contatos.detalharContato(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /contatos e PUT /contatos/:id: cria ou edita um contato. Repetir um cadastro com o mesmo id
 * responde 200 com o contato já gravado.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function salvar(req: Request, res: Response, next: NextFunction) {
	try {
		const id = parametroOpcional(req, "id");
		if (id) {
			const dados = await contatos.salvarContato(usuarioDe(req), req.body, id);
			res.json({ sucesso: true, dados });
			return;
		}
		const { dados, repetido } = await contatos.criarContato(usuarioDe(req), req.body);
		if (repetido) res.json({ sucesso: true, dados, repetido });
		else res.status(201).json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /contatos/:id/historico: registra uma anotação no histórico do contato.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function historico(req: Request, res: Response, next: NextFunction) {
	try {
		const corpo: Record<string, unknown> =
			typeof req.body === "object" && req.body !== null ? { ...req.body } : {};
		await contatos.anotarHistorico(usuarioDe(req), parametro(req, "id"), corpo.texto);
		res.status(201).json({ sucesso: true });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * Responde o resultado de uma alteração de vínculo.
 *
 * @param res - Resposta HTTP.
 * @param ok - Se o vínculo mudou.
 * @param semAcesso - Mensagem quando não mudou por falta de acesso.
 */
function responderVinculo(res: Response, ok: boolean, semAcesso: string) {
	res.status(ok ? 200 : 404).json({
		sucesso: ok,
		mensagem: ok ? "Vínculo atualizado." : semAcesso,
	});
}

/**
 * POST /contatos/:id/vinculos: vincula ou desvincula o contato de um imóvel num papel.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function vincular(req: Request, res: Response, next: NextFunction) {
	try {
		const ok = await contatos.alterarVinculoImovel(usuarioDe(req), parametro(req, "id"), req.body);
		responderVinculo(res, ok, "Contato ou imóvel sem acesso.");
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /contatos-acessos: usuários ativos do painel que podem ver contatos.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function usuariosAcesso(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({ sucesso: true, dados: await contatos.usuariosParaAcesso(usuarioDe(req)) });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /contatos/:id/relacoes: inclui ou remove um vínculo pessoal ou empresarial entre contatos.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function relacao(req: Request, res: Response, next: NextFunction) {
	try {
		const ok = await contatos.alterarRelacao(usuarioDe(req), parametro(req, "id"), req.body);
		responderVinculo(res, ok, "Contato não encontrado.");
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /contatos/:id/conjuges: o cônjuge do contato ou as opções para vincular um.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function conjuges(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await contatos.conjugeDoContato(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

export { listar, detalhe, salvar, historico, vincular, relacao, usuariosAcesso, conjuges };
