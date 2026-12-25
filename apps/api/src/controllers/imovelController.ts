import * as imoveis from "@crm/domain/src/imoveis/servico";

import { parametro } from "../validacoes/parametros";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * POST /imoveis: cadastra um imóvel com fotos, características e proprietários.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function criarImovel(req: Request, res: Response, next: NextFunction) {
	try {
		const { dados, repetido } = await imoveis.criarImovel(usuarioDe(req), req.body);
		if (repetido) res.json({ sucesso: true, dados, repetido });
		else res.status(201).json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /imoveis: listagem paginada e filtrada dos imóveis visíveis ao usuário.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function listarImoveis(req: Request, res: Response, next: NextFunction) {
	try {
		const pagina = await imoveis.listarImoveis(usuarioDe(req), req.query);
		res.json({ sucesso: true, ...pagina });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /imoveis/:id: ficha completa do imóvel.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function buscarImovel(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await imoveis.fichaDoImovel(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * PUT /imoveis/:id: edita o imóvel ou, sem permissão direta, registra um pedido de edição (202).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function atualizarImovel(req: Request, res: Response, next: NextFunction) {
	try {
		const resultado = await imoveis.atualizarImovel(usuarioDe(req), parametro(req, "id"), req.body);
		res.status("pendente" in resultado ? 202 : 200).json({ sucesso: true, ...resultado });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * DELETE /imoveis/:id: exclui o imóvel e aprova os pedidos de exclusão pendentes dele.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function removerImovel(req: Request, res: Response, next: NextFunction) {
	try {
		await imoveis.removerImovel(usuarioDe(req), parametro(req, "id"));
		res.status(204).send();
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /opcoes-cadastro: opções dos seletores dos formulários (contatos, responsáveis e imóveis).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function opcoesCadastro(req: Request, res: Response, next: NextFunction) {
	try {
		res.json({ sucesso: true, ...(await imoveis.opcoesCadastro(usuarioDe(req))) });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

export { opcoesCadastro, criarImovel, listarImoveis, buscarImovel, atualizarImovel, removerImovel };
