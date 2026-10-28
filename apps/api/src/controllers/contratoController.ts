import { planejarVistoria, planilhaVistoria } from "../services/vistoria";
import { buscarCaracteristicas } from "../services/caracteristicas";
import type { Imovel } from "../tipos";
import { carregarProprios, idsProprios } from "../services/imoveisProprios";
import {
	capturarAdministracao,
	wordAdministracao,
	wordAdministracaoBase,
} from "../services/administracaoContrato";
import type { NextFunction, Request, Response } from "express";
import {
	AGREEMENT_FILE_TYPES,
	agreementDocumentCategory,
	AGREEMENT_FILES_MAX,
	AGREEMENT_KINDS,
	type AgreementData,
} from "@crm/shared";
import pool from "../db/pool";
import transacao from "../db/transacao";
import { gestao } from "../services/acessoImoveis";
import { arquivoValido, nomeArquivo } from "../services/arquivosContrato";
import { validarConfiguracao } from "../services/configuracaoContrato";
import { pdfDeWord, pdfDePlanilha } from "../services/conversaoPdf";
import {
	conferirAcesso,
	sincronizarContatos,
	conferirCasaisVendedores,
} from "../services/contatosContrato";
import * as documentos from "../services/documentoContrato";
import { prepararModeloBase } from "../services/modeloBaseContrato";
import { renderizar } from "../services/preenchimentoDocx";
import { ErroContrato, pendencias, validarContrato } from "../services/validacaoContrato";
import type { Executor, Usuario } from "../tipos";
import { parametro, parametroOpcional } from "../validacoes/parametros";
import { comoErro, usuarioDe } from "./erros";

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
 * @param e - Erro capturado.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
function tratar(e: unknown, res: Response, next: NextFunction) {
	if (e instanceof ErroContrato)
		return res
			.status(e.status)
			.json({ sucesso: false, mensagem: e.message, ...(e.campos ? { campos: e.campos } : {}) });
	const { code, constraint } = comoErro(e);
	if (code === "23505" && constraint === "contratos_imovel_ativo")
		return res.status(409).json({
			sucesso: false,
			mensagem:
				"Este imóvel já possui um contrato. Edite ou exclua o contrato existente antes de criar outro.",
			campos: { imovel_id: "Imóvel já possui contrato." },
		});
	if (code === "23505" && constraint === "contato_conjuges_pkey")
		return res.status(409).json({ sucesso: false, mensagem: "Uma das pessoas já possui cônjuge." });
	next(e);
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
	const r = (
		await db.query<Contrato>(
			`SELECT * FROM contratos WHERE id=$1 AND excluido_em IS NULL${travar ? " FOR UPDATE" : ""}`,
			[id],
		)
	).rows[0];
	if (!r || (!gestao(usuario) && r.criado_por !== usuario.id))
		throw new ErroContrato("Contrato não encontrado.", 404);
	await conferirAcesso(db, usuario, r.dados);
	return r;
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
	const d = validarContrato(entrada);
	const r = await transacao(async (db) => {
		await conferirAcesso(db, usuario, d);
		const atual = id ? await obter(db, usuario, id, true) : undefined;
		if (atual && versao !== atual.versao)
			throw new ErroContrato("Este contrato foi atualizado. Reabra a versão mais recente.", 409);
		// Operational source metadata is immutable from this form; do not trust a client snapshot.
		if (atual?.dados.gestao) d.gestao = atual.dados.gestao;
		await sincronizarContatos(db, usuario, d);
		await conferirCasaisVendedores(db, d);
		if (d.com_administracao) {
			d.administracao = await capturarAdministracao(db, d);
			await conferirAcesso(db, usuario, d);
		}
		const dados = JSON.stringify(d);
		const gravado = (
			atual
				? await db.query<Contrato>(
						"UPDATE contratos SET titulo=$2,imovel_id=$3,dados=$4,versao=versao+1,atualizado_em=now() WHERE id=$1 RETURNING *",
						[atual.id, d.titulo, d.imovel_id, dados],
					)
				: await db.query<Contrato>(
						"INSERT INTO contratos(criado_por,imovel_id,titulo,dados) VALUES($1,$2,$3,$4) RETURNING *",
						[usuario.id, d.imovel_id, d.titulo, dados],
					)
		).rows[0];
		if (!gravado) throw new Error("Contrato não gravado.");
		await db.query(
			"INSERT INTO contrato_versoes(contrato_id,versao,dados,criado_por) VALUES($1,$2,$3,$4)",
			[gravado.id, gravado.versao, dados, usuario.id],
		);
		return gravado;
	});
	return { ...r, pendencias: pendencias(r.dados) };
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
		const r = await persistir(usuarioDe(req), corpo.dados, id, corpo.versao);
		res.status(id ? 200 : 201).json({
			sucesso: true,
			dados: {
				...r,
				dados: gestao(usuarioDe(req)) ? r.dados : { ...r.dados, administracao: null },
			},
		});
	} catch (e) {
		tratar(e, res, next);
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
		const mod = typeof req.query.modalidade === "string" ? req.query.modalidade : undefined;
		if (mod && !AGREEMENT_KINDS.some((k) => k === mod))
			throw new ErroContrato("Modalidade inválida.");
		const rows = (
			await pool.query<Contrato>(
				`SELECT * FROM contratos WHERE excluido_em IS NULL AND ($1::text IS NULL OR dados->>'modalidade'=$1)${gestao(usuario) ? "" : " AND criado_por=$2"} ORDER BY atualizado_em DESC,id LIMIT 500`,
				gestao(usuario) ? [mod ?? null] : [mod ?? null, usuario.id],
			)
		).rows;
		const proprios = idsProprios(await carregarProprios(pool));
		const dados = [];
		for (const r of rows) {
			try {
				await conferirAcesso(pool, usuario, r.dados);
			} catch (e) {
				if (e instanceof ErroContrato && e.status === 404) continue;
				throw e;
			}
			const arquivo =
				(
					await pool.query<ArquivoMeta>(
						"SELECT id,nome,mime,versao,criado_em,categoria FROM contrato_arquivos WHERE contrato_id=$1 AND categoria='contrato' AND (versao=$2 OR ($3 AND versao<=$2)) ORDER BY criado_em DESC,id DESC LIMIT 1",
						[r.id, r.versao, r.dados.externo],
					)
				).rows[0] ?? null;
			const d = r.dados;
			const imovel = (
				await pool.query<{ id: string; endereco: string; foto: string | null; uso: string | null }>(
					`SELECT i.id,concat_ws(', ',nullif(i.logradouro,''),nullif(i.numero,''),nullif(i.complemento,''),nullif(i.bairro,''),nullif(i.cidade,''),nullif(i.estado,'')) endereco,(SELECT f.url FROM imovel_fotos f WHERE f.imovel_id=i.id ORDER BY f.is_capa DESC,f.ordem LIMIT 1) foto,i.tipo_imovel uso FROM imoveis i WHERE i.id=$1`,
					[r.imovel_id],
				)
			).rows[0];
			const gestao = {
				...d.gestao,
				...(d.dia_pagamento ? { dia_pagamento: d.dia_pagamento } : {}),
				...("garantia" in d && d.modalidade === "locacao"
					? { vencimento: d.vencimento, dia_pagamento: d.dia_pagamento, uso: d.uso }
					: {}),
				...(d.gestao?.administracao_percentual === undefined && d.com_administracao
					? { administracao_percentual: "10" }
					: {}),
				...(d.administracao_valor != null ? { administracao_valor: d.administracao_valor } : {}),
			};
			dados.push({
				proprio: proprios.has(r.imovel_id),
				imovel,
				gestao,
				id: r.id,
				titulo: r.titulo,
				versao: r.versao,
				atualizado_em: r.atualizado_em,
				modalidade: d.modalidade,
				locadores: d.locadores.map((p) => p.nome),
				locatarios: d.locatarios.map((p) => p.nome),
				valor: d.aluguel,
				inicio: d.inicio,
				fim:
					d.modalidade === "venda"
						? (d.financeiro?.finalizacao ?? ("fim" in d ? d.fim : ""))
						: "fim" in d
							? d.fim
							: "",
				externo: d.externo,
				com_administracao: !!d.com_administracao,
				arquivo,
			});
		}
		res.json({ sucesso: true, dados });
	} catch (e) {
		tratar(e, res, next);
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
		const r = await obter(pool, usuario, parametro(req, "id"));
		const arquivos = (
			await pool.query<ArquivoMeta>(
				"SELECT id,nome,mime,versao,criado_em,categoria FROM contrato_arquivos WHERE contrato_id=$1 ORDER BY criado_em DESC,id DESC",
				[r.id],
			)
		).rows;
		const versoes = (
			await pool.query(
				"SELECT versao,criado_em,COALESCE((dados->>'externo')::boolean,false) externo FROM contrato_versoes WHERE contrato_id=$1 ORDER BY versao DESC",
				[r.id],
			)
		).rows;
		res.json({
			sucesso: true,
			dados: {
				...r,
				dados: gestao(usuario) ? r.dados : { ...r.dados, administracao: null },
				arquivos,
				versoes,
				pendencias: pendencias(r.dados),
				pode_baixar: gestao(usuario),
			},
		});
	} catch (e) {
		tratar(e, res, next);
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
			const r = await pool.query(
				"SELECT dados,versao,atualizado_em FROM contrato_configuracao WHERE id=1",
			);
			return res.json({ sucesso: true, dados: r.rows[0] });
		}
		const corpo: Record<string, unknown> =
			typeof req.body === "object" && req.body !== null ? { ...req.body } : {};
		if (!Number.isInteger(corpo.versao))
			throw new ErroContrato("Informe a versão da configuração.");
		const dados = validarConfiguracao(corpo.dados);
		const r = await pool.query(
			"UPDATE contrato_configuracao SET dados=$1,versao=versao+1,atualizado_em=now(),atualizado_por=$2 WHERE id=1 AND versao=$3 RETURNING dados,versao,atualizado_em",
			[JSON.stringify(dados), usuario.id, corpo.versao],
		);
		if (!r.rows[0])
			throw new ErroContrato("Configuração alterada por outra pessoa. Reabra a tela.", 409);
		res.json({ sucesso: true, dados: r.rows[0] });
	} catch (e) {
		tratar(e, res, next);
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
		"Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(nome).replace(/'/g, "%27")}`,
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
		const r = await obter(pool, usuario, parametro(req, "id"));
		const v = typeof req.query.versao === "string" ? Number(req.query.versao) : r.versao;
		if (!Number.isInteger(v) || v < 1) throw new ErroContrato("Versão inválida.");
		const formato = parametro(req, "formato");
		if (formato !== "pdf" && formato !== "docx") throw new ErroContrato("Formato inválido.");
		const snapshot = (
			await pool.query<{ dados: AgreementData }>(
				"SELECT dados FROM contrato_versoes WHERE contrato_id=$1 AND versao=$2",
				[r.id, v],
			)
		).rows[0];
		if (!snapshot) throw new ErroContrato("Versão não encontrada.", 404);
		const d = snapshot.dados;
		await conferirAcesso(pool, usuario, d);
		if (req.query.tipo && req.query.tipo !== "administracao")
			throw new ErroContrato("Tipo de documento inválido.");
		if (req.query.tipo === "administracao") {
			if (d.modalidade !== "locacao" || !d.com_administracao || !d.administracao)
				throw new ErroContrato("Esta versão não possui contrato de administração.", 404);
			const word = await wordAdministracao(d.administracao, { minuta: true });
			enviar(
				res,
				formato === "pdf" ? await pdfDeWord(word) : word,
				formato === "pdf" ? "application/pdf" : DOCX,
				nomeArquivo("Administração - " + r.titulo, formato),
				req.query.visualizar === "1",
			);
			return;
		}
		if (d.externo) throw new ErroContrato("Esta versão é externa. Use o arquivo anexado.", 422);
		const faltas = pendencias(d);
		if (faltas.length) throw new ErroContrato(faltas.join(" "), 422);
		const inline = req.query.visualizar === "1";
		const nome = nomeArquivo(r.titulo, formato);
		if (formato === "pdf") {
			enviar(res, await documentos.pdf(d), "application/pdf", nome, inline);
			return;
		}
		enviar(res, await documentos.word(d), DOCX, nome, inline);
	} catch (e) {
		tratar(e, res, next);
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
		const categoria = agreementDocumentCategory.safeParse(req.query.categoria ?? "contrato");
		if (!categoria.success) throw new ErroContrato("Selecione um tipo de documento válido.");
		const mime = req.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
		if (!AGREEMENT_FILE_TYPES.some((t) => t === mime))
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
		nome = nome.replace(/[\\/\p{Cc}]/gu, "_").slice(0, 180) || "Contrato";
		const r = await transacao(async (db) => {
			const c = await obter(db, usuario, parametro(req, "id"), true);
			if (c.dados.modalidade === "venda" && categoria.data !== "contrato")
				throw new ErroContrato("Venda permite somente arquivo de contrato.");
			const n = await db.query<{ n: number }>(
				"SELECT count(*)::int n FROM contrato_arquivos WHERE contrato_id=$1",
				[c.id],
			);
			if ((n.rows[0]?.n ?? 0) >= AGREEMENT_FILES_MAX)
				throw new ErroContrato(
					`Limite de ${String(AGREEMENT_FILES_MAX)} arquivos por contrato.`,
					409,
				);
			return (
				await db.query(
					"INSERT INTO contrato_arquivos(contrato_id,versao,nome,mime,conteudo,criado_por,categoria) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,nome,versao",
					[c.id, c.versao, nome, mime, corpo, usuario.id, categoria.data],
				)
			).rows[0];
		});
		res.status(201).json({ sucesso: true, dados: r });
	} catch (e) {
		tratar(e, res, next);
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
		const c = await obter(pool, usuario, parametro(req, "id"));
		const arquivoId = parametro(req, "arquivoId");
		if (!UUID.test(arquivoId)) throw new ErroContrato("Arquivo não encontrado.", 404);
		const a = (
			await pool.query<{ nome: string; mime: string; conteudo: Buffer }>(
				"SELECT nome,mime,conteudo FROM contrato_arquivos WHERE contrato_id=$1 AND id=$2",
				[c.id, arquivoId],
			)
		).rows[0];
		if (!a) throw new ErroContrato("Arquivo não encontrado.", 404);
		const inline = req.query.visualizar === "1";
		if (req.query.formato === "pdf" && a.mime !== "application/pdf") {
			enviar(
				res,
				await pdfDeWord(a.conteudo),
				"application/pdf",
				nomeArquivo(c.titulo, "pdf"),
				inline,
			);
			return;
		}
		enviar(
			res,
			a.conteudo,
			a.mime,
			nomeArquivo(c.titulo, a.mime === "application/pdf" ? "pdf" : "docx"),
			inline,
		);
	} catch (e) {
		tratar(e, res, next);
	}
}

/**
 * Deletes only the confirmed attachment, serialized with uploads on the same contract.
 *
 * @param req - HTTP request.
 * @param res - HTTP response.
 * @param next - Unexpected error handler.
 */
async function excluirArquivo(req: Request, res: Response, next: NextFunction) {
	try {
		if (req.query.confirmar !== "true") throw new ErroContrato("Confirme a exclusão do documento.");
		const arquivoId = parametro(req, "arquivoId");
		if (!UUID.test(arquivoId)) throw new ErroContrato("Arquivo não encontrado.", 404);
		await transacao(async (db) => {
			const c = await obter(db, usuarioDe(req), parametro(req, "id"), true);
			const r = await db.query(
				"DELETE FROM contrato_arquivos WHERE contrato_id=$1 AND id=$2 RETURNING id",
				[c.id, arquivoId],
			);
			if (!r.rowCount) throw new ErroContrato("Arquivo não encontrado.", 404);
		});
		res.status(204).end();
	} catch (e) {
		tratar(e, res, next);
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
			const c = await obter(db, usuario, parametro(req, "id"), true);
			if (c.versao !== versao)
				throw new ErroContrato("O contrato foi alterado. Atualize a lista antes de excluir.", 409);
			await db.query("UPDATE contratos SET excluido_em=now(),excluido_por=$2 WHERE id=$1", [
				c.id,
				usuario.id,
			]);
		});
		res.status(204).end();
	} catch (e) {
		tratar(e, res, next);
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
		if (req.query.tipo === "administracao") {
			if (req.query.modalidade !== "locacao")
				throw new ErroContrato("Administração disponível apenas para locação.");
			enviar(res, await wordAdministracaoBase(), DOCX, "Contrato base - Administração.docx");
			return;
		}
		if (req.query.tipo !== undefined) throw new ErroContrato("Tipo de modelo inválido.");
		const m = prepararModeloBase(req.query.modalidade, req.query.garantia);
		enviar(res, await renderizar(m.conteudo, m.modelo), DOCX, m.nome);
	} catch (e) {
		tratar(e, res, next);
	}
}

export {
	excluirArquivo,
	anexar,
	arquivo,
	baixar,
	configuracao,
	detalhe,
	excluir,
	listar,
	modeloBase,
	salvar,
};

/** Generates the same blank visit checklist for entry and exit from current property data. */
export async function vistoria(req: Request, res: Response, next: NextFunction) {
	try {
		const formato = parametro(req, "formato");
		if (formato !== "xlsx" && formato !== "pdf") throw new ErroContrato("Formato inválido.");
		const r = await obter(pool, usuarioDe(req), parametro(req, "id"));
		if (r.dados.modalidade === "venda")
			throw new ErroContrato("Vistoria disponível para locação e temporada.", 400);
		const p = (
			await pool.query<Imovel & { mobiliado: boolean | null }>(
				"SELECT * FROM imoveis WHERE id=$1",
				[r.imovel_id],
			)
		).rows[0];
		if (!p) throw new ErroContrato("Imóvel não encontrado.", 404);
		const plano = planejarVistoria({
			...p,
			caracteristicas: await buscarCaracteristicas(pool, p.id),
		});
		const xlsx = await planilhaVistoria(plano, {
			endereco: [p.logradouro, p.numero, p.complemento, p.bairro, p.cidade, p.estado, p.cep]
				.filter(Boolean)
				.join(", "),
			locadores: r.dados.locadores.map((x) => x.nome).join("; "),
			locatarios: r.dados.locatarios.map((x) => x.nome).join("; "),
		});
		enviar(
			res,
			formato === "pdf" ? await pdfDePlanilha(xlsx) : xlsx,
			formato === "pdf"
				? "application/pdf"
				: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			`Vistoria.${formato}`,
			req.query.visualizar === "1",
		);
	} catch (e) {
		tratar(e, res, next);
	}
}
