import {
	CONTACT_DOCUMENT_KINDS,
	CONTACT_DOCUMENT_MAX_BYTES,
	CONTACT_DOCUMENTS_MAX,
	CONTACT_PHOTO_MAX_BYTES,
} from "@crm/shared";

import transacao from "../db/transacao";
import { filtro, parametrosFiltro } from "../services/acessoContatos";
import { extensaoImagem } from "../services/arquivosLocais";
import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Executor, Usuario } from "../tipos";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Colunas da listagem: metadados, nunca o conteúdo. */
const COLUNAS = "id,nome,tipo,mime,criado_em,octet_length(conteudo) tamanho";

/**
 * Trava o contato quando o usuário o acessa: serializa o limite de documentos e a foto.
 *
 * @param client - Transação em curso.
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns Verdadeiro quando o contato existe e o usuário o acessa.
 */
async function acesso(client: Executor, usuario: Usuario, id: string): Promise<boolean> {
	const r = await client.query(
		`SELECT c.id FROM contatos c WHERE c.id=$1 AND ${filtro(usuario, "c", "$2")} FOR UPDATE`,
		[id, ...parametrosFiltro(usuario)],
	);
	return r.rows.length > 0;
}

/**
 * Registra uma operação no histórico do contato.
 *
 * @param client - Transação em curso.
 * @param contatoId - Id do contato.
 * @param usuario - Quem fez a operação.
 * @param texto - Descrição da operação.
 */
async function registrar(client: Executor, contatoId: string, usuario: Usuario, texto: string) {
	await client.query(
		"INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)",
		[contatoId, texto, usuario.id],
	);
}

const ausente = (res: Response) =>
	res.status(404).json({ sucesso: false, mensagem: "Contato ou documento não encontrado." });

/**
 * PDF íntegro o bastante para ser aceito: cabeçalho `%PDF-`, marcador final e até 10 MB.
 *
 * @param b - Corpo recebido.
 *
 * @returns Verdadeiro para um PDF aceitável.
 */
function pdfValido(b: unknown): boolean {
	return (
		Buffer.isBuffer(b) &&
		b.length >= 12 &&
		b.length <= CONTACT_DOCUMENT_MAX_BYTES &&
		b.subarray(0, 5).toString() === "%PDF-" &&
		b.subarray(-1024).toString().includes("%%EOF")
	);
}

/**
 * Tipo MIME declarado na requisição, sem parâmetros.
 *
 * @param req - Requisição HTTP.
 *
 * @returns O tipo em minúsculas, ou texto vazio.
 */
const mimeDe = (req: Request) => req.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";

/**
 * GET /contatos/:id/documentos: documentos do contato, sem o conteúdo.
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
		const id = parametro(req, "id");
		const dados = await transacao(async (c) => {
			if (!(await acesso(c, usuario, id))) return null;
			return (
				await c.query(
					`SELECT ${COLUNAS} FROM contato_documentos WHERE contato_id=$1 ORDER BY criado_em DESC,id`,
					[id],
				)
			).rows;
		});
		if (!dados) return ausente(res);
		res.json({ sucesso: true, dados });
	} catch (e) {
		next(e);
	}
}

/**
 * POST /contatos/:id/documentos?tipo=: anexa um PDF ou imagem (até 10 MB, 50 por contato).
 * O nome do arquivo vem em `X-File-Name`, codificado como componente de URL.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function enviar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const id = parametro(req, "id");
		const mime = mimeDe(req),
			b: unknown = req.body;
		if (mime === "application/pdf" ? !pdfValido(b) : !extensaoImagem(b, mime))
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Envie PDF, JPEG, PNG ou WebP válido, até 10 MB." });
		const tipo = req.query.tipo;
		let nome: string;
		try {
			nome = decodeURIComponent(req.get("x-file-name") ?? "");
		} catch {
			return res.status(400).json({ sucesso: false, mensagem: "Nome de arquivo inválido." });
		}
		if (
			!nome.trim() ||
			nome.length > 160 ||
			/[\\/\p{Cc}]/u.test(nome) ||
			!CONTACT_DOCUMENT_KINDS.some((k) => k === tipo)
		)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Informe uma categoria e um nome de arquivo válido." });
		const resultado = await transacao(async (c) => {
			if (!(await acesso(c, usuario, id))) return null;
			const n = await c.query<{ n: number }>(
				"SELECT count(*)::int n FROM contato_documentos WHERE contato_id=$1",
				[id],
			);
			if ((n.rows[0]?.n ?? 0) >= CONTACT_DOCUMENTS_MAX) return "limite";
			const r = await c.query<{ id: string; tipo: string }>(
				`INSERT INTO contato_documentos(contato_id,nome,tipo,mime,conteudo,criado_por) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${COLUNAS}`,
				[id, nome.trim(), tipo, mime, b, usuario.id],
			);
			const doc = r.rows[0];
			if (doc) await registrar(c, id, usuario, `Documento anexado: ${doc.tipo} · ${doc.id}`);
			return doc ?? null;
		});
		if (!resultado) return ausente(res);
		if (resultado === "limite")
			return res.status(409).json({
				sucesso: false,
				mensagem: `Limite de ${String(CONTACT_DOCUMENTS_MAX)} documentos por contato.`,
			});
		res.status(201).json({ sucesso: true, dados: resultado });
	} catch (e) {
		next(e);
	}
}

/**
 * GET /contatos/:id/documentos/:documentoId: baixa o documento, ou o abre no navegador com
 * `?visualizar=1`. Cada consulta entra no histórico.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function ler(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const id = parametro(req, "id"),
			documentoId = parametro(req, "documentoId");
		if (!UUID.test(documentoId)) return ausente(res);
		const d = await transacao(async (c) => {
			if (!(await acesso(c, usuario, id))) return undefined;
			const r = await c.query<{ nome: string; mime: string; conteudo: Buffer }>(
				"SELECT nome,mime,conteudo FROM contato_documentos WHERE id=$1 AND contato_id=$2",
				[documentoId, id],
			);
			if (r.rows[0]) await registrar(c, id, usuario, `Documento consultado: ${documentoId}`);
			return r.rows[0];
		});
		if (!d) return ausente(res);
		res.set({
			"Content-Type": d.mime,
			"Content-Disposition": `${req.query.visualizar === "1" ? "inline" : "attachment"}; filename="documento"; filename*=UTF-8''${encodeURIComponent(d.nome).replace(/'/g, "%27")}`,
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "default-src 'none'; sandbox",
		});
		res.send(d.conteudo);
	} catch (e) {
		next(e);
	}
}

/**
 * DELETE /contatos/:id/documentos/:documentoId: exclui o documento e registra no histórico.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function remover(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const id = parametro(req, "id"),
			documentoId = parametro(req, "documentoId");
		if (!UUID.test(documentoId)) return ausente(res);
		const ok = await transacao(async (c) => {
			if (!(await acesso(c, usuario, id))) return false;
			const r = await c.query(
				"DELETE FROM contato_documentos WHERE id=$1 AND contato_id=$2 RETURNING id",
				[documentoId, id],
			);
			if (r.rows.length) await registrar(c, id, usuario, `Documento excluído: ${documentoId}`);
			return r.rows.length > 0;
		});
		if (!ok) return ausente(res);
		res.json({ sucesso: true });
	} catch (e) {
		next(e);
	}
}

/**
 * GET /contatos/:id/foto: a foto do contato.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function lerFoto(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const id = parametro(req, "id");
		const foto = await transacao(async (c) => {
			if (!(await acesso(c, usuario, id))) return undefined;
			return (
				await c.query<{ mime: string; conteudo: Buffer }>(
					"SELECT mime,conteudo FROM contato_fotos WHERE contato_id=$1",
					[id],
				)
			).rows[0];
		});
		if (!foto) return ausente(res);
		res.set({
			"Content-Type": foto.mime,
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
		});
		res.send(foto.conteudo);
	} catch (e) {
		next(e);
	}
}

/**
 * PUT /contatos/:id/foto: grava ou troca a foto (JPEG, PNG ou WebP até 2 MB).
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function enviarFoto(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const id = parametro(req, "id");
		const mime = mimeDe(req),
			b: unknown = req.body;
		if (!Buffer.isBuffer(b) || b.length > CONTACT_PHOTO_MAX_BYTES || !extensaoImagem(b, mime))
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Envie JPEG, PNG ou WebP de até 2 MB." });
		const ok = await transacao(async (c) => {
			if (!(await acesso(c, usuario, id))) return false;
			await c.query(
				"INSERT INTO contato_fotos(contato_id,mime,conteudo) VALUES($1,$2,$3) ON CONFLICT(contato_id) DO UPDATE SET mime=excluded.mime,conteudo=excluded.conteudo,atualizado_em=now()",
				[id, mime, b],
			);
			await registrar(c, id, usuario, "Foto do contato atualizada");
			return true;
		});
		if (!ok) return ausente(res);
		res.json({ sucesso: true });
	} catch (e) {
		next(e);
	}
}

/**
 * DELETE /contatos/:id/foto: remove a foto do contato.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function removerFoto(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const id = parametro(req, "id");
		const ok = await transacao(async (c) => {
			if (!(await acesso(c, usuario, id))) return false;
			await c.query("DELETE FROM contato_fotos WHERE contato_id=$1", [id]);
			await registrar(c, id, usuario, "Foto do contato removida");
			return true;
		});
		if (!ok) return ausente(res);
		res.json({ sucesso: true });
	} catch (e) {
		next(e);
	}
}
export { listar, enviar, ler, remover, lerFoto, enviarFoto, removerFoto };
