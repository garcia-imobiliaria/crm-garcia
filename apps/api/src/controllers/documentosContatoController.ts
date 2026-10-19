import { filtro, parametrosFiltro } from "@crm/domain/acesso/acessoContatos";
import { extensaoImagem } from "@crm/domain/armazenamento/arquivosLocais";
import transacao from "@crm/domain/comum/transacao";
import {
	CONTACT_DOCUMENT_KINDS,
	CONTACT_DOCUMENT_MAX_BYTES,
	CONTACT_DOCUMENTS_MAX,
	CONTACT_PHOTO_MAX_BYTES,
} from "@crm/shared";

import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Executor, Usuario } from "@crm/domain/comum/tipos";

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
	const resultado = await client.query(
		`SELECT c.id FROM contatos c WHERE c.id=$1 AND ${filtro(usuario, "c", "$2")} FOR UPDATE`,
		[id, ...parametrosFiltro(usuario)],
	);
	return resultado.rows.length > 0;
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
 * @param corpo - Corpo recebido.
 *
 * @returns Verdadeiro para um PDF aceitável.
 */
function pdfValido(corpo: unknown): boolean {
	return (
		Buffer.isBuffer(corpo) &&
		corpo.length >= 12 &&
		corpo.length <= CONTACT_DOCUMENT_MAX_BYTES &&
		corpo.subarray(0, 5).toString() === "%PDF-" &&
		corpo.subarray(-1024).toString().includes("%%EOF")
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
		const dados = await transacao(async (cliente) => {
			if (!(await acesso(cliente, usuario, id))) return null;
			return (
				await cliente.query(
					`SELECT ${COLUNAS} FROM contato_documentos WHERE contato_id=$1 ORDER BY criado_em DESC,id`,
					[id],
				)
			).rows;
		});
		if (!dados) return ausente(res);
		res.json({ sucesso: true, dados });
	} catch (erro) {
		next(erro);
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
			corpo: unknown = req.body;
		if (mime === "application/pdf" ? !pdfValido(corpo) : !extensaoImagem(corpo, mime))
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
			!CONTACT_DOCUMENT_KINDS.some((tipoDocumento) => tipoDocumento === tipo)
		)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Informe uma categoria e um nome de arquivo válido." });
		const resultado = await transacao(async (cliente) => {
			if (!(await acesso(cliente, usuario, id))) return null;
			const contagem = await cliente.query<{ n: number }>(
				"SELECT count(*)::int n FROM contato_documentos WHERE contato_id=$1",
				[id],
			);
			if ((contagem.rows[0]?.n ?? 0) >= CONTACT_DOCUMENTS_MAX) return "limite";
			const inserido = await cliente.query<{ id: string; tipo: string }>(
				`INSERT INTO contato_documentos(contato_id,nome,tipo,mime,conteudo,criado_por) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${COLUNAS}`,
				[id, nome.trim(), tipo, mime, corpo, usuario.id],
			);
			const documento = inserido.rows[0];
			if (documento)
				await registrar(
					cliente,
					id,
					usuario,
					`Documento anexado: ${documento.tipo} · ${documento.id}`,
				);
			return documento ?? null;
		});
		if (!resultado) return ausente(res);
		if (resultado === "limite")
			return res.status(409).json({
				sucesso: false,
				mensagem: `Limite de ${String(CONTACT_DOCUMENTS_MAX)} documentos por contato.`,
			});
		res.status(201).json({ sucesso: true, dados: resultado });
	} catch (erro) {
		next(erro);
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
		const arquivo = await transacao(async (cliente) => {
			if (!(await acesso(cliente, usuario, id))) return undefined;
			const resultado = await cliente.query<{ nome: string; mime: string; conteudo: Buffer }>(
				"SELECT nome,mime,conteudo FROM contato_documentos WHERE id=$1 AND contato_id=$2",
				[documentoId, id],
			);
			if (resultado.rows[0])
				await registrar(cliente, id, usuario, `Documento consultado: ${documentoId}`);
			return resultado.rows[0];
		});
		if (!arquivo) return ausente(res);
		res.set({
			"Content-Type": arquivo.mime,
			"Content-Disposition": `${req.query.visualizar === "1" ? "inline" : "attachment"}; filename="documento"; filename*=UTF-8''${encodeURIComponent(arquivo.nome).replaceAll("'", "%27")}`,
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "default-src 'none'; sandbox",
		});
		res.send(arquivo.conteudo);
	} catch (erro) {
		next(erro);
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
		const ok = await transacao(async (cliente) => {
			if (!(await acesso(cliente, usuario, id))) return false;
			const resultado = await cliente.query(
				"DELETE FROM contato_documentos WHERE id=$1 AND contato_id=$2 RETURNING id",
				[documentoId, id],
			);
			if (resultado.rows.length)
				await registrar(cliente, id, usuario, `Documento excluído: ${documentoId}`);
			return resultado.rows.length > 0;
		});
		if (!ok) return ausente(res);
		res.json({ sucesso: true });
	} catch (erro) {
		next(erro);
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
		const foto = await transacao(async (cliente) => {
			if (!(await acesso(cliente, usuario, id))) return undefined;
			return (
				await cliente.query<{ mime: string; conteudo: Buffer }>(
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
	} catch (erro) {
		next(erro);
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
			corpo: unknown = req.body;
		if (
			!Buffer.isBuffer(corpo) ||
			corpo.length > CONTACT_PHOTO_MAX_BYTES ||
			!extensaoImagem(corpo, mime)
		)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Envie JPEG, PNG ou WebP de até 2 MB." });
		const ok = await transacao(async (cliente) => {
			if (!(await acesso(cliente, usuario, id))) return false;
			await cliente.query(
				"INSERT INTO contato_fotos(contato_id,mime,conteudo) VALUES($1,$2,$3) ON CONFLICT(contato_id) DO UPDATE SET mime=excluded.mime,conteudo=excluded.conteudo,atualizado_em=now()",
				[id, mime, corpo],
			);
			await registrar(cliente, id, usuario, "Foto do contato atualizada");
			return true;
		});
		if (!ok) return ausente(res);
		res.json({ sucesso: true });
	} catch (erro) {
		next(erro);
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
		const ok = await transacao(async (cliente) => {
			if (!(await acesso(cliente, usuario, id))) return false;
			await cliente.query("DELETE FROM contato_fotos WHERE contato_id=$1", [id]);
			await registrar(cliente, id, usuario, "Foto do contato removida");
			return true;
		});
		if (!ok) return ausente(res);
		res.json({ sucesso: true });
	} catch (erro) {
		next(erro);
	}
}
export { listar, enviar, ler, remover, lerFoto, enviarFoto, removerFoto };
