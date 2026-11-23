import * as repositorio from "@crm/domain/src/mapeamento/repositorio";
import { negociar } from "@crm/domain/src/mapeamento/servico";
import {
	exclusaoArea,
	exclusaoPin,
	gravacaoArea,
	nomePin,
	novoPin,
	vinculoArea,
} from "@crm/shared";

import { parametro } from "../validacoes/parametros";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/**
 * Responde 400 no envelope de erro da API.
 *
 * @param res - Resposta HTTP.
 * @param mensagem - Mensagem ao usuário.
 */
function invalido(res: Response, mensagem: string) {
	res.status(400).json({ sucesso: false, mensagem });
}

/**
 * POST /mapeamento/street-view: conta uma abertura do Street View; 429 quando o limite do mês acabou.
 *
 * @param _req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function reservarVistaRua(_req: Request, res: Response) {
	const reserva = await repositorio.reservarVistaRua();
	if (!reserva) {
		res
			.status(429)
			.json({ sucesso: false, mensagem: "Limite mensal de 5.000 aberturas atingido." });
		return;
	}
	res.json(reserva);
}

/**
 * GET /mapeamento/street-view: uso do Street View no mês e os avisos emitidos.
 *
 * @param _req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function avisosVistaRua(_req: Request, res: Response) {
	res.json(await repositorio.avisosVistaRua());
}

/**
 * GET /mapeamento/pins: pins visíveis ao usuário.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function listarPins(req: Request, res: Response) {
	res.json({ dados: await repositorio.listarPins(usuarioDe(req)) });
}

/**
 * POST /mapeamento/pins: cria um pin do usuário.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function criarPin(req: Request, res: Response) {
	const entrada = novoPin.safeParse(req.body);
	if (!entrada.success) {
		invalido(res, "Dados inválidos.");
		return;
	}
	await repositorio.criarPin(usuarioDe(req), entrada.data.nome, entrada.data.ponto);
	res.status(201).json({ sucesso: true });
}

/**
 * PUT /mapeamento/pins/:id: renomeia um pin; 404 quando o usuário não pode editá-lo.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function alterarPin(req: Request, res: Response) {
	const entrada = nomePin.safeParse(req.body);
	if (!entrada.success) {
		invalido(res, "Informe um nome de até 200 caracteres.");
		return;
	}
	if (!(await repositorio.alterarPin(usuarioDe(req), parametro(req, "id"), entrada.data.nome))) {
		res.status(404).json({ sucesso: false, mensagem: "Pin indisponível para edição." });
		return;
	}
	res.json({ sucesso: true });
}

/**
 * DELETE /mapeamento/pins/:id: exclui um pin confirmado; 404 quando o usuário não pode excluí-lo.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function excluirPin(req: Request, res: Response) {
	if (!exclusaoPin.safeParse(req.body).success) {
		invalido(res, "Confirme a exclusão.");
		return;
	}
	if (!(await repositorio.excluirPin(usuarioDe(req), parametro(req, "id")))) {
		res.status(404).json({ sucesso: false, mensagem: "Pin indisponível para exclusão." });
		return;
	}
	res.status(204).end();
}

/**
 * GET /mapeamento/equipe: usuários que podem receber acesso às áreas.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function equipe(req: Request, res: Response) {
	res.json(await repositorio.equipe(usuarioDe(req)));
}

/**
 * GET /mapeamento: áreas visíveis ao usuário.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function listarAreas(req: Request, res: Response) {
	res.json({ dados: await repositorio.areas(usuarioDe(req)) });
}

/**
 * POST /mapeamento: cria ou altera uma área; 409 quando a versão enviada está desatualizada.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function salvarArea(req: Request, res: Response, next: NextFunction) {
	const entrada = gravacaoArea.safeParse(req.body);
	if (!entrada.success) {
		invalido(res, "Revise os dados e o contorno da área.");
		return;
	}
	try {
		const versao = await repositorio.salvar(usuarioDe(req), entrada.data);
		if (!versao) {
			res.status(409).json({
				sucesso: false,
				mensagem: "Área indisponível para esta alteração. Recarregue a ficha.",
			});
			return;
		}
		res.json({ versao });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * DELETE /mapeamento/:id: exclui a área na versão informada; 409 quando ela mudou.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function excluirArea(req: Request, res: Response) {
	const entrada = exclusaoArea.safeParse(req.body);
	if (!entrada.success) {
		invalido(res, "Dados inválidos.");
		return;
	}
	const excluida = await repositorio.excluirArea(
		usuarioDe(req),
		parametro(req, "id"),
		entrada.data.versao,
	);
	res.sendStatus(excluida ? 204 : 409);
}

/**
 * POST /mapeamento/:id/venda: registra a venda da área e o fechamento de cada imóvel.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function venderArea(req: Request, res: Response, next: NextFunction) {
	try {
		res.json(await negociar(usuarioDe(req), parametro(req, "id"), req.body));
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /mapeamento/:id/historico: revisões da área.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function historico(req: Request, res: Response) {
	res.json({ dados: await repositorio.historico(usuarioDe(req), parametro(req, "id")) });
}

/**
 * GET /mapeamento/:id/imoveis: imóveis que podem ser vinculados à área.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function opcoesImoveis(req: Request, res: Response) {
	res.json({ dados: await repositorio.opcoes(usuarioDe(req), parametro(req, "id")) });
}

/**
 * PUT /mapeamento/:id/imoveis: inclui ou retira um imóvel da área; 403 fora do alcance do usuário.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
export async function vincularImovel(req: Request, res: Response, next: NextFunction) {
	const entrada = vinculoArea.safeParse(req.body);
	if (!entrada.success) {
		invalido(res, "Dados inválidos.");
		return;
	}
	try {
		const vinculado = await repositorio.vincular(
			usuarioDe(req),
			parametro(req, "id"),
			entrada.data.imovel,
			entrada.data.incluir,
		);
		res.sendStatus(vinculado ? 204 : 403);
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}
