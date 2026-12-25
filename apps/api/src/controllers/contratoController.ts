import * as imoveisProprios from "@crm/domain/src/contratos/imoveisProprios";
import * as contratos from "@crm/domain/src/contratos/servico";
import { AGREEMENT_DOCUMENT_TYPES } from "@crm/shared";

import { parametro, parametroOpcional } from "../validacoes/parametros";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Documento } from "@crm/domain/src/contratos/servico";

/**
 * Envia um documento com cabeçalhos restritivos.
 *
 * @param res - Resposta HTTP.
 * @param documento - Bytes, tipo e nome do arquivo.
 * @param inline - Abre no navegador em vez de baixar.
 */
function enviar(res: Response, documento: Documento, inline = false) {
	res.set({
		"Content-Type": documento.mime,
		"Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(documento.nome).replaceAll("'", "%27")}`,
		"Cache-Control": "no-store",
		"X-Content-Type-Options": "nosniff",
		"Content-Security-Policy": "sandbox; default-src 'none'",
	});
	res.send(documento.conteudo);
}

/**
 * Lê um parâmetro de consulta que só pode ser texto.
 *
 * @param req - Requisição HTTP.
 * @param nome - Nome do parâmetro.
 *
 * @returns O valor, ou `undefined`.
 */
function consulta(req: Request, nome: string): string | undefined {
	const valor = req.query[nome];
	return typeof valor === "string" ? valor : undefined;
}

/**
 * POST /contratos e PUT /contratos/:id: grava uma versão do contrato. Repetir um cadastro com o
 * mesmo id responde 200 com `repetido` e o contrato já gravado.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function salvar(req: Request, res: Response, next: NextFunction) {
	try {
		const id = parametroOpcional(req, "id");
		const corpo: Record<string, unknown> =
			typeof req.body === "object" && req.body !== null ? { ...req.body } : {};
		if (id) {
			const dados = await contratos.salvarContrato(usuarioDe(req), corpo.dados, id, corpo.versao);
			res.json({ sucesso: true, dados });
			return;
		}
		const { dados, repetido } = await contratos.criarContrato(usuarioDe(req), corpo);
		if (repetido) res.json({ sucesso: true, dados, repetido });
		else res.status(201).json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /contratos?modalidade=: contratos de uma modalidade, com o documento atual de cada um.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function listar(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await contratos.listarContratos(usuarioDe(req), consulta(req, "modalidade"));
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /contratos/:id: contrato com documentos, histórico de versões e pendências.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function detalhe(req: Request, res: Response, next: NextFunction) {
	try {
		const dados = await contratos.detalharContrato(usuarioDe(req), parametro(req, "id"));
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET e PUT /contratos/configuracao: padrões dos novos contratos de locação.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function configuracao(req: Request, res: Response, next: NextFunction) {
	try {
		const dados =
			req.method === "GET" ?
				await contratos.lerConfiguracao(usuarioDe(req))
			:	await contratos.gravarConfiguracao(usuarioDe(req), req.body);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /contratos/:id/baixar/:formato: Word ou PDF de uma versão gerada (a atual, ou `?versao=`).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function baixar(req: Request, res: Response, next: NextFunction) {
	try {
		const documento = await contratos.documentoDaVersao(usuarioDe(req), parametro(req, "id"), {
			formato: parametro(req, "formato"),
			versao: consulta(req, "versao"),
			tipo: req.query.tipo,
		});
		enviar(res, documento, req.query.visualizar === "1");
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * POST /contratos/:id/documentos: anexa um PDF ou Word à versão atual.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function anexar(req: Request, res: Response, next: NextFunction) {
	try {
		const mime = req.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
		if (!AGREEMENT_DOCUMENT_TYPES.some((tipo) => tipo === mime))
			return res.status(415).json({ sucesso: false, mensagem: "Envie PDF ou DOCX." });
		const anexo = await contratos.anexarDocumento(usuarioDe(req), parametro(req, "id"), {
			mime,
			conteudo: req.body,
			nome: req.get("x-file-name"),
			categoria: req.query.categoria,
		});
		res.status(201).json({ sucesso: true, dados: anexo });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /contratos/:id/documentos/:documentoId: baixa o arquivo anexado, ou o PDF dele com
 * `?formato=pdf` quando é Word.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function documento(req: Request, res: Response, next: NextFunction) {
	try {
		const documento = await contratos.documentoDoContrato(
			usuarioDe(req),
			parametro(req, "id"),
			parametro(req, "documentoId"),
			req.query.formato,
		);
		enviar(res, documento, req.query.visualizar === "1");
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * DELETE /contratos/:id?versao=: exclui o contrato e libera o imóvel; versões e anexos ficam.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function excluir(req: Request, res: Response, next: NextFunction) {
	try {
		await contratos.excluirContrato(usuarioDe(req), parametro(req, "id"), req.query.versao);
		res.status(204).end();
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /contratos/modelo-base: documento base em branco (Word, ou PDF nos de cadastro), sem dados
 * de cadastros.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function modeloBase(req: Request, res: Response, next: NextFunction) {
	try {
		enviar(
			res,
			await contratos.documentoModeloBase(
				usuarioDe(req),
				req.query.modalidade,
				req.query.garantia,
				req.query.tipo,
				req.query.formato,
			),
		);
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET /api/contratos/:id/vistoria/:formato — planilha de vistoria em branco do imóvel.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Próximo middleware.
 */
async function vistoria(req: Request, res: Response, next: NextFunction) {
	try {
		const documento = await contratos.documentoVistoria(
			usuarioDe(req),
			parametro(req, "id"),
			parametro(req, "formato"),
		);
		enviar(res, documento, req.query.visualizar === "1");
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * GET e PUT /api/contratos/proprios — regras de imóveis próprios (gestão).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Próximo middleware.
 */
async function proprios(req: Request, res: Response, next: NextFunction) {
	try {
		const dados =
			req.method === "GET" ?
				await imoveisProprios.lerImoveisProprios(usuarioDe(req))
			:	await imoveisProprios.gravarImoveisProprios(usuarioDe(req), req.body);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

/**
 * Exclui um anexo confirmado pela gestão.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Próximo middleware.
 */
async function excluirDocumento(req: Request, res: Response, next: NextFunction) {
	try {
		await contratos.excluirDocumento(
			usuarioDe(req),
			parametro(req, "id"),
			parametro(req, "documentoId"),
			req.query.confirmar === "true",
		);
		res.status(204).end();
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
}

export {
	excluirDocumento,
	anexar,
	documento,
	baixar,
	configuracao,
	detalhe,
	excluir,
	listar,
	modeloBase,
	proprios,
	salvar,
	vistoria,
};
