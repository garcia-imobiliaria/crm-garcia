import { gestao } from "@crm/domain/acesso/acessoImoveis";
import pool from "@crm/domain/comum/pool";
import transacao from "@crm/domain/comum/transacao";
import {
	capturarAdministracao,
	wordAdministracao,
} from "@crm/domain/contratos/administracaoContrato";
import { arquivoValido, nomeArquivo } from "@crm/domain/contratos/arquivosContrato";
import { validarConfiguracao } from "@crm/domain/contratos/configuracaoContrato";
import { conferirAcesso, sincronizarContatos } from "@crm/domain/contratos/contatosContrato";
import { pdfDeWord } from "@crm/domain/contratos/conversaoPdf";
import * as documentos from "@crm/domain/contratos/documentoContrato";
import { prepararModeloBase } from "@crm/domain/contratos/modeloBaseContrato";
import { renderizar } from "@crm/domain/contratos/preenchimentoDocx";
import { ErroContrato, pendencias, validarContrato } from "@crm/domain/contratos/validacaoContrato";
import { AGREEMENT_FILE_TYPES, AGREEMENT_FILES_MAX, AGREEMENT_KINDS } from "@crm/shared";

import { parametro, parametroOpcional } from "../validacoes/parametros";

import { comoErro, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Executor, Usuario } from "@crm/domain/comum/tipos";
import type { AgreementData } from "@crm/shared";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Linha de `contratos`. */
interface Contrato {
	id: string;
	criado_por: string;
	imovel_id: string;
	titulo: string;
	dados: AgreementData;
	versao: number;
	criado_em: Date;
	atualizado_em: Date;
}

/** Colunas de `contratos` que formam um {@link Contrato}. */
const COLUNAS_CONTRATO = "id,criado_por,imovel_id,titulo,dados,versao,criado_em,atualizado_em";

/** Metadados de um arquivo anexado. */
interface ArquivoMeta {
	id: string;
	nome: string;
	mime: string;
	versao: number;
	criado_em: Date;
}

/**
 * Responde um erro de contrato com o status e as mensagens por campo; qualquer outro vai ao
 * tratador do Express.
 *
 * @param erro - Erro capturado.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
function tratar(erro: unknown, res: Response, next: NextFunction) {
	if (erro instanceof ErroContrato)
		return res.status(erro.status).json({
			sucesso: false,
			mensagem: erro.message,
			...(erro.campos ? { campos: erro.campos } : {}),
		});
	const { code, constraint } = comoErro(erro);
	if (code === "23505" && constraint === "contratos_imovel_ativo")
		return res.status(409).json({
			sucesso: false,
			mensagem:
				"Este imóvel já possui um contrato. Edite ou exclua o contrato existente antes de criar outro.",
			campos: { imovel_id: "Imóvel já possui contrato." },
		});
	if (code === "23505" && constraint === "contato_conjuges_pkey")
		return res.status(409).json({ sucesso: false, mensagem: "Uma das pessoas já possui cônjuge." });
	next(erro);
}

/**
 * Contrato ativo que o usuário pode ver: a gestão vê todos, o corretor os que criou, e todos
 * precisam acessar o imóvel e os contatos citados.
 *
 * @param db - Conexão ou transação.
 * @param usuario - Usuário autenticado.
 * @param id - Id do contrato.
 * @param travar - Trava a linha até o fim da transação.
 *
 * @returns O contrato.
 */
async function obter(
	db: Executor,
	usuario: Usuario,
	id: string,
	travar = false,
): Promise<Contrato> {
	const contrato = (
		await db.query<Contrato>(
			`SELECT ${COLUNAS_CONTRATO} FROM contratos WHERE id=$1 AND excluido_em IS NULL${travar ? " FOR UPDATE" : ""}`,
			[id],
		)
	).rows[0];
	if (!contrato || (!gestao(usuario) && contrato.criado_por !== usuario.id))
		throw new ErroContrato("Contrato não encontrado.", 404);
	await conferirAcesso(db, usuario, contrato.dados);
	return contrato;
}

/**
 * Grava uma versão nova: valida, completa os contatos e guarda o texto da versão.
 *
 * @param usuario - Usuário autenticado.
 * @param entrada - Dados recebidos.
 * @param id - Contrato a editar; sem ele, cria.
 * @param versao - Versão que o editor viu, obrigatória ao editar.
 *
 * @returns A linha gravada e as pendências.
 */
async function persistir(usuario: Usuario, entrada: unknown, id?: string, versao?: unknown) {
	if (id && !Number.isInteger(versao)) throw new ErroContrato("Informe a versão do contrato.");
	const validado = validarContrato(entrada);
	const resultado = await transacao(async (db) => {
		await conferirAcesso(db, usuario, validado);
		const atual = id ? await obter(db, usuario, id, true) : undefined;
		if (atual && versao !== atual.versao)
			throw new ErroContrato("Este contrato foi atualizado. Reabra a versão mais recente.", 409);
		await sincronizarContatos(db, usuario, validado);
		if (validado.com_administracao) {
			validado.administracao = await capturarAdministracao(db, validado);
			await conferirAcesso(db, usuario, validado);
		}
		const dados = JSON.stringify(validado);
		const gravado = (
			atual ?
				await db.query<Contrato>(
					"UPDATE contratos SET titulo=$2,imovel_id=$3,dados=$4,versao=versao+1,atualizado_em=now() WHERE id=$1 RETURNING *",
					[atual.id, validado.titulo, validado.imovel_id, dados],
				)
			:	await db.query<Contrato>(
					"INSERT INTO contratos(criado_por,imovel_id,titulo,dados) VALUES($1,$2,$3,$4) RETURNING *",
					[usuario.id, validado.imovel_id, validado.titulo, dados],
				)).rows[0];
		if (!gravado) throw new Error("Contrato não gravado.");
		await db.query(
			"INSERT INTO contrato_versoes(contrato_id,versao,dados,criado_por) VALUES($1,$2,$3,$4)",
			[gravado.id, gravado.versao, dados, usuario.id],
		);
		return gravado;
	});
	return { ...resultado, pendencias: pendencias(resultado.dados) };
}

/**
 * POST /contratos e PUT /contratos/:id: grava uma versão do contrato.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function salvar(req: Request, res: Response, next: NextFunction) {
	try {
		const id = parametroOpcional(req, "id");
		const corpo: Record<string, unknown> =
			typeof req.body === "object" && req.body !== null ? { ...req.body } : {};
		const salvo = await persistir(usuarioDe(req), corpo.dados, id, corpo.versao);
		res.status(id ? 200 : 201).json({
			sucesso: true,
			dados: {
				...salvo,
				dados: gestao(usuarioDe(req)) ? salvo.dados : { ...salvo.dados, administracao: null },
			},
		});
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * GET /contratos?modalidade=: contratos de uma modalidade, com o arquivo atual de cada um.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function listar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const modalidade = typeof req.query.modalidade === "string" ? req.query.modalidade : undefined;
		if (modalidade && !AGREEMENT_KINDS.some((tipo) => tipo === modalidade))
			throw new ErroContrato("Modalidade inválida.");
		const rows = (
			await pool.query<Contrato>(
				`SELECT ${COLUNAS_CONTRATO} FROM contratos WHERE excluido_em IS NULL AND ($1::text IS NULL OR dados->>'modalidade'=$1)${gestao(usuario) ? "" : " AND criado_por=$2"} ORDER BY atualizado_em DESC,id LIMIT 500`,
				gestao(usuario) ? [modalidade ?? null] : [modalidade ?? null, usuario.id],
			)
		).rows;
		const dados = [];
		for (const contrato of rows) {
			try {
				await conferirAcesso(pool, usuario, contrato.dados);
			} catch (erro) {
				if (erro instanceof ErroContrato && erro.status === 404) continue;
				throw erro;
			}
			const arquivo =
				(
					await pool.query<ArquivoMeta>(
						"SELECT id,nome,mime,versao,criado_em FROM contrato_arquivos WHERE contrato_id=$1 AND (versao=$2 OR ($3 AND versao<=$2)) ORDER BY criado_em DESC,id DESC LIMIT 1",
						[contrato.id, contrato.versao, contrato.dados.externo],
					)
				).rows[0] ?? null;
			const conteudo = contrato.dados;
			dados.push({
				id: contrato.id,
				titulo: contrato.titulo,
				versao: contrato.versao,
				atualizado_em: contrato.atualizado_em,
				modalidade: conteudo.modalidade,
				locadores: conteudo.locadores.map((parte) => parte.nome),
				locatarios: conteudo.locatarios.map((parte) => parte.nome),
				valor: conteudo.aluguel,
				inicio: conteudo.inicio,
				fim: "fim" in conteudo ? conteudo.fim : "",
				externo: conteudo.externo,
				com_administracao: !!conteudo.com_administracao,
				arquivo,
			});
		}
		res.json({ sucesso: true, dados });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * GET /contratos/:id: contrato com arquivos, histórico de versões e pendências.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function detalhe(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const contrato = await obter(pool, usuario, parametro(req, "id"));
		const arquivos = (
			await pool.query<ArquivoMeta>(
				"SELECT id,nome,mime,versao,criado_em FROM contrato_arquivos WHERE contrato_id=$1 ORDER BY criado_em DESC,id DESC",
				[contrato.id],
			)
		).rows;
		const versoes = (
			await pool.query(
				"SELECT versao,criado_em,COALESCE((dados->>'externo')::boolean,false) externo FROM contrato_versoes WHERE contrato_id=$1 ORDER BY versao DESC",
				[contrato.id],
			)
		).rows;
		res.json({
			sucesso: true,
			dados: {
				...contrato,
				dados: gestao(usuario) ? contrato.dados : { ...contrato.dados, administracao: null },
				arquivos,
				versoes,
				pendencias: pendencias(contrato.dados),
				pode_baixar: gestao(usuario),
			},
		});
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * GET e PUT /contratos/configuracao: padrões dos novos contratos de locação. A gravação recusa
 * a versão desatualizada.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function configuracao(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		if (req.method === "GET") {
			const resultado = await pool.query(
				"SELECT dados,versao,atualizado_em FROM contrato_configuracao WHERE id=1",
			);
			return res.json({ sucesso: true, dados: resultado.rows[0] });
		}
		const corpo: Record<string, unknown> =
			typeof req.body === "object" && req.body !== null ? { ...req.body } : {};
		if (!Number.isInteger(corpo.versao))
			throw new ErroContrato("Informe a versão da configuração.");
		const dados = validarConfiguracao(corpo.dados);
		const resultado = await pool.query(
			"UPDATE contrato_configuracao SET dados=$1,versao=versao+1,atualizado_em=now(),atualizado_por=$2 WHERE id=1 AND versao=$3 RETURNING dados,versao,atualizado_em",
			[JSON.stringify(dados), usuario.id, corpo.versao],
		);
		if (!resultado.rows[0])
			throw new ErroContrato("Configuração alterada por outra pessoa. Reabra a tela.", 409);
		res.json({ sucesso: true, dados: resultado.rows[0] });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * Envia um arquivo com cabeçalhos restritivos.
 *
 * @param res - Resposta HTTP.
 * @param conteudo - Bytes do arquivo.
 * @param mime - Tipo do arquivo.
 * @param nome - Nome do download.
 * @param inline - Abre no navegador em vez de baixar.
 */
function enviar(res: Response, conteudo: Buffer, mime: string, nome: string, inline = false) {
	res.set({
		"Content-Type": mime,
		"Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(nome).replaceAll("'", "%27")}`,
		"Cache-Control": "no-store",
		"X-Content-Type-Options": "nosniff",
		"Content-Security-Policy": "sandbox; default-src 'none'",
	});
	res.send(conteudo);
}

/**
 * GET /contratos/:id/baixar/:formato: Word ou PDF de uma versão gerada (a atual, ou `?versao=`).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function baixar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const contrato = await obter(pool, usuario, parametro(req, "id"));
		const versao =
			typeof req.query.versao === "string" ? Number(req.query.versao) : contrato.versao;
		if (!Number.isInteger(versao) || versao < 1) throw new ErroContrato("Versão inválida.");
		const formato = parametro(req, "formato");
		if (formato !== "pdf" && formato !== "docx") throw new ErroContrato("Formato inválido.");
		const snapshot = (
			await pool.query<{ dados: AgreementData }>(
				"SELECT dados FROM contrato_versoes WHERE contrato_id=$1 AND versao=$2",
				[contrato.id, versao],
			)
		).rows[0];
		if (!snapshot) throw new ErroContrato("Versão não encontrada.", 404);
		const conteudo = snapshot.dados;
		await conferirAcesso(pool, usuario, conteudo);
		if (req.query.tipo && req.query.tipo !== "administracao")
			throw new ErroContrato("Tipo de documento inválido.");
		if (req.query.tipo === "administracao") {
			if (
				conteudo.modalidade !== "locacao" ||
				!conteudo.com_administracao ||
				!conteudo.administracao
			)
				throw new ErroContrato("Esta versão não possui contrato de administração.", 404);
			const word = await wordAdministracao(conteudo.administracao);
			enviar(
				res,
				formato === "pdf" ? await pdfDeWord(word) : word,
				formato === "pdf" ? "application/pdf" : DOCX,
				nomeArquivo(`Administração - ${contrato.titulo}`, formato),
				req.query.visualizar === "1",
			);
			return;
		}
		if (conteudo.externo)
			throw new ErroContrato("Esta versão é externa. Use o arquivo anexado.", 422);
		const faltas = pendencias(conteudo);
		if (faltas.length) throw new ErroContrato(faltas.join(" "), 422);
		const inline = req.query.visualizar === "1";
		const nome = nomeArquivo(contrato.titulo, formato);
		if (formato === "pdf") {
			enviar(res, await documentos.pdf(conteudo), "application/pdf", nome, inline);
			return;
		}
		enviar(res, await documentos.word(conteudo), DOCX, nome, inline);
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * POST /contratos/:id/documentos: anexa um PDF ou Word (até 10 MB, 20 por contrato) à versão atual.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function anexar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const mime = req.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
		if (!AGREEMENT_FILE_TYPES.some((tipo) => tipo === mime))
			return res.status(415).json({ sucesso: false, mensagem: "Envie PDF ou DOCX." });
		const corpo: unknown = req.body;
		if (!Buffer.isBuffer(corpo) || !(await arquivoValido(corpo, mime)))
			throw new ErroContrato("Arquivo inválido: envie um PDF ou DOCX íntegro de até 10 MB.");
		let nome: string;
		try {
			nome = decodeURIComponent(req.get("x-file-name") ?? "Contrato");
		} catch {
			throw new ErroContrato("Nome de arquivo inválido.");
		}
		nome = nome.replaceAll(/[\\/\p{Cc}]/gu, "_").slice(0, 180) || "Contrato";
		const anexo = await transacao(async (db) => {
			const contrato = await obter(db, usuario, parametro(req, "id"), true);
			const contagem = await db.query<{ n: number }>(
				"SELECT count(*)::int n FROM contrato_arquivos WHERE contrato_id=$1",
				[contrato.id],
			);
			if ((contagem.rows[0]?.n ?? 0) >= AGREEMENT_FILES_MAX)
				throw new ErroContrato(
					`Limite de ${String(AGREEMENT_FILES_MAX)} arquivos por contrato.`,
					409,
				);
			return (
				await db.query(
					"INSERT INTO contrato_arquivos(contrato_id,versao,nome,mime,conteudo,criado_por) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,nome,versao",
					[contrato.id, contrato.versao, nome, mime, corpo, usuario.id],
				)
			).rows[0];
		});
		res.status(201).json({ sucesso: true, dados: anexo });
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * GET /contratos/:id/documentos/:arquivoId: baixa o arquivo anexado, ou o PDF dele com
 * `?formato=pdf` quando é Word.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function arquivo(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const contrato = await obter(pool, usuario, parametro(req, "id"));
		const arquivoId = parametro(req, "arquivoId");
		if (!UUID.test(arquivoId)) throw new ErroContrato("Arquivo não encontrado.", 404);
		const arquivo = (
			await pool.query<{ nome: string; mime: string; conteudo: Buffer }>(
				"SELECT nome,mime,conteudo FROM contrato_arquivos WHERE contrato_id=$1 AND id=$2",
				[contrato.id, arquivoId],
			)
		).rows[0];
		if (!arquivo) throw new ErroContrato("Arquivo não encontrado.", 404);
		const inline = req.query.visualizar === "1";
		if (req.query.formato === "pdf" && arquivo.mime !== "application/pdf") {
			enviar(
				res,
				await pdfDeWord(arquivo.conteudo),
				"application/pdf",
				nomeArquivo(contrato.titulo, "pdf"),
				inline,
			);
			return;
		}
		enviar(
			res,
			arquivo.conteudo,
			arquivo.mime,
			nomeArquivo(contrato.titulo, arquivo.mime === "application/pdf" ? "pdf" : "docx"),
			inline,
		);
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * DELETE /contratos/:id?versao=: exclui o contrato e libera o imóvel; versões e anexos ficam.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function excluir(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const versao = Number(req.query.versao);
		if (!Number.isInteger(versao))
			throw new ErroContrato("Informe a versão do contrato para confirmar a exclusão.");
		await transacao(async (db) => {
			const contrato = await obter(db, usuario, parametro(req, "id"), true);
			if (contrato.versao !== versao)
				throw new ErroContrato("O contrato foi alterado. Atualize a lista antes de excluir.", 409);
			await db.query("UPDATE contratos SET excluido_em=now(),excluido_por=$2 WHERE id=$1", [
				contrato.id,
				usuario.id,
			]);
		});
		res.status(204).end();
	} catch (erro) {
		tratar(erro, res, next);
	}
}

/**
 * GET /contratos/modelo-base: modelo Word editável, sem dados de cadastros.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function modeloBase(req: Request, res: Response, next: NextFunction) {
	try {
		const modeloBase = prepararModeloBase(req.query.modalidade, req.query.garantia);
		enviar(res, await renderizar(modeloBase.conteudo, modeloBase.modelo), DOCX, modeloBase.nome);
	} catch (erro) {
		tratar(erro, res, next);
	}
}

export { anexar, arquivo, baixar, configuracao, detalhe, excluir, listar, modeloBase, salvar };
