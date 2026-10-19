import path from "node:path";

import { podeVer } from "@crm/domain/acesso/acessoImoveis";
import * as arquivos from "@crm/domain/armazenamento/arquivosLocais";
import pool from "@crm/domain/comum/pool";
import transacao from "@crm/domain/comum/transacao";

import { parametro } from "../validacoes/parametros";

import { comoErro, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";
import type { PoolClient } from "pg";

import type { Usuario } from "@crm/domain/comum/tipos";

const PREFIXO = "/api/arquivos/";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface Foto {
	id: string;
	url: string;
	ordem: number;
	is_capa: boolean;
	titulo: string | null;
}

/** Desfecho de uma operação sobre a galeria: sucesso com `dados` ou falha com `status` HTTP. */
interface Resultado {
	status?: number;
	mensagem?: string;
	dados?: Foto[];
	removida?: string;
	urls?: string[];
}

async function autorizarEdicao(
	client: PoolClient,
	usuario: Usuario,
	id: string,
): Promise<Resultado | null> {
	const { rows } = await client.query<{ id: string; criado_por: string | null }>(
		"SELECT id, criado_por FROM imoveis WHERE id=$1 FOR UPDATE",
		[id],
	);
	if (!rows[0]) return { status: 404, mensagem: "Imóvel não encontrado." };
	if (
		!["administrador", "gerente", "marketing"].includes(usuario.perfil) &&
		rows[0].criado_por !== usuario.id
	)
		return {
			status: 403,
			mensagem: "Apenas o responsável pelo cadastro ou a gestão pode alterar estas fotos.",
		};
	return null;
}
async function galeria(client: PoolClient, id: string): Promise<Foto[]> {
	return (
		await client.query<Foto>(
			"SELECT id, url, ordem, is_capa, titulo FROM imovel_fotos WHERE imovel_id=$1 ORDER BY is_capa DESC, ordem, id",
			[id],
		)
	).rows;
}
const responder = (res: Response, resultado: Resultado, status = 200) =>
	res
		.status(resultado.status || status)
		.json(
			resultado.status ?
				{ sucesso: false, mensagem: resultado.mensagem }
			:	{ sucesso: true, dados: resultado.dados },
		);

/** POST /imoveis/:id/fotos: grava uma foto enviada como corpo binário e devolve a galeria. */
async function enviar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	const extensao = arquivos.extensaoImagem(
		req.body,
		(req.get("content-type") ?? "").split(";")[0]?.toLowerCase() ?? "",
	);
	if (!extensao)
		return res.status(400).json({
			sucesso: false,
			mensagem: "Envie uma imagem JPEG, PNG ou WebP válida de até 10 MB.",
		});
	let nome: string | undefined,
		concluido = false;
	try {
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const negado = await autorizarEdicao(client, usuario, parametro(req, "id"));
			if (negado) return negado;
			const fotos = await galeria(client, parametro(req, "id"));
			if (fotos.length >= 60)
				return { status: 409, mensagem: "O limite é de 60 fotos por imóvel." };
			nome = await arquivos.salvar(req.body, extensao);
			await client.query(
				"INSERT INTO imovel_fotos (imovel_id,url,ordem,is_capa) VALUES ($1,$2,$3,$4)",
				[
					parametro(req, "id"),
					PREFIXO + nome,
					Math.max(-1, ...fotos.map((foto) => foto.ordem)) + 1,
					fotos.length === 0,
				],
			);
			return { dados: await galeria(client, parametro(req, "id")) };
		});
		concluido = !resultado.status;
		return responder(res, resultado, 201);
	} catch (erro) {
		next(erro);
		return;
	} finally {
		if (nome && !concluido)
			try {
				await arquivos.remover(nome);
			} catch {
				console.error("Arquivo de upload pendente de limpeza.");
			}
	}
}

/** PUT /imoveis/:id/fotos/ordem: reordena a galeria; a primeira foto vira a capa. */
async function ordenar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	const ids = req.body?.ids;
	if (
		!Array.isArray(ids) ||
		ids.length > 1000 ||
		ids.some((id) => typeof id !== "string" || !UUID.test(id)) ||
		new Set(ids).size !== ids.length
	)
		return res
			.status(400)
			.json({ sucesso: false, mensagem: "Informe a lista de fotos sem repetições." });
	try {
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const negado = await autorizarEdicao(client, usuario, parametro(req, "id"));
			if (negado) return negado;
			const atuais = await galeria(client, parametro(req, "id"));
			if (atuais.length !== ids.length || atuais.some((foto) => !ids.includes(foto.id)))
				return { status: 409, mensagem: "A galeria mudou. Atualize a página e tente novamente." };
			await client.query("UPDATE imovel_fotos SET is_capa=FALSE WHERE imovel_id=$1", [
				parametro(req, "id"),
			]);
			for (let ordem = 0; ordem < ids.length; ordem++)
				await client.query(
					"UPDATE imovel_fotos SET ordem=$1,is_capa=$2 WHERE id=$3 AND imovel_id=$4",
					[ordem, ordem === 0, ids[ordem], parametro(req, "id")],
				);
			return { dados: await galeria(client, parametro(req, "id")) };
		});
		return responder(res, resultado);
	} catch (erro) {
		next(erro);
		return;
	}
}

/** DELETE /imoveis/:id/fotos/:fotoId: remove uma foto e reordena as restantes. */
async function remover(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	if (!UUID.test(parametro(req, "fotoId")))
		return res.status(400).json({ sucesso: false, mensagem: "Foto inválida." });
	try {
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const negado = await autorizarEdicao(client, usuario, parametro(req, "id"));
			if (negado) return negado;
			const fotos = await galeria(client, parametro(req, "id"));
			const foto = fotos.find((item) => item.id === parametro(req, "fotoId"));
			if (!foto) return { status: 404, mensagem: "Foto não encontrada." };
			await client.query("DELETE FROM imovel_fotos WHERE id=$1 AND imovel_id=$2", [
				foto.id,
				parametro(req, "id"),
			]);
			const restantes = fotos.filter((item) => item.id !== foto.id);
			await client.query("UPDATE imovel_fotos SET is_capa=FALSE WHERE imovel_id=$1", [
				parametro(req, "id"),
			]);
			for (const [ordem, foto] of restantes.entries())
				await client.query("UPDATE imovel_fotos SET ordem=$1,is_capa=$2 WHERE id=$3", [
					ordem,
					ordem === 0,
					foto.id,
				]);
			return { dados: await galeria(client, parametro(req, "id")), removida: foto.url };
		});
		if (resultado.removida?.startsWith(PREFIXO))
			try {
				await arquivos.remover(resultado.removida.slice(PREFIXO.length));
			} catch {
				console.error("Foto removida da galeria; arquivo pendente de limpeza.");
			}
		return responder(res, resultado);
	} catch (erro) {
		next(erro);
		return;
	}
}

/** GET /arquivos/:nome: serve uma foto local a quem pode ver o imóvel dono dela. */
async function ler(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	if (!arquivos.nomeValido(parametro(req, "nome")))
		return res.status(404).json({ sucesso: false, mensagem: "Arquivo não encontrado." });
	try {
		// Só serve arquivos ainda vinculados a uma foto. Nunca expõe a pasta inteira.
		const { rows } = await pool.query(
			"SELECT i.criado_por,i.visivel_corretores FROM imovel_fotos f JOIN imoveis i ON i.id=f.imovel_id WHERE f.url=$1 LIMIT 1",
			[PREFIXO + parametro(req, "nome")],
		);
		if (!rows[0] || !podeVer(usuario, rows[0]))
			return res.status(404).json({ sucesso: false, mensagem: "Arquivo não encontrado." });
		res.set("X-Content-Type-Options", "nosniff");
		res.set("Content-Security-Policy", "default-src 'none'");
		res.sendFile(
			path.join(arquivos.raiz(), parametro(req, "nome")),
			{ cacheControl: false },
			(erro) => {
				if (!erro) return;
				if (comoErro(erro).code === "ENOENT")
					return res.status(404).json({ sucesso: false, mensagem: "Arquivo não encontrado." });
				next(erro);
			},
		);
	} catch (erro) {
		next(erro);
		return;
	}
}

/** PUT /imoveis/:id/fotos/:fotoId: altera o título de uma foto. */
async function renomear(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	if (
		!UUID.test(parametro(req, "fotoId")) ||
		typeof req.body?.titulo !== "string" ||
		req.body.titulo.length > 160
	)
		return res
			.status(400)
			.json({ sucesso: false, mensagem: "Informe um título de até 160 caracteres." });
	try {
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const negado = await autorizarEdicao(client, usuario, parametro(req, "id"));
			if (negado) return negado;
			const resultado = await client.query(
				"UPDATE imovel_fotos SET titulo=$1 WHERE id=$2 AND imovel_id=$3 RETURNING id",
				[req.body.titulo.trim() || null, parametro(req, "fotoId"), parametro(req, "id")],
			);
			return resultado.rows.length ?
					{ dados: await galeria(client, parametro(req, "id")) }
				:	{ status: 404, mensagem: "Foto não encontrada." };
		});
		return responder(res, resultado);
	} catch (erro) {
		next(erro);
	}
}

/** POST /imoveis/:id/fotos/remover: remove várias fotos de uma vez e reordena as restantes. */
async function removerLote(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	const ids = req.body?.ids;
	if (
		!Array.isArray(ids) ||
		!ids.length ||
		ids.length > 1000 ||
		ids.some((id) => !UUID.test(id)) ||
		new Set(ids).size !== ids.length
	)
		return res.status(400).json({ sucesso: false, mensagem: "Selecione as fotos sem repetições." });
	try {
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const negado = await autorizarEdicao(client, usuario, parametro(req, "id"));
			if (negado) return negado;
			const atuais = await galeria(client, parametro(req, "id"));
			if (ids.some((id) => !atuais.some((foto) => foto.id === id)))
				return { status: 409, mensagem: "A galeria mudou. Atualize antes de remover." };
			await client.query("DELETE FROM imovel_fotos WHERE imovel_id=$1 AND id=ANY($2::uuid[])", [
				parametro(req, "id"),
				ids,
			]);
			const restantes = atuais.filter((foto) => !ids.includes(foto.id));
			await client.query("UPDATE imovel_fotos SET is_capa=FALSE WHERE imovel_id=$1", [
				parametro(req, "id"),
			]);
			for (const [ordem, foto] of restantes.entries())
				await client.query("UPDATE imovel_fotos SET ordem=$1,is_capa=$2 WHERE id=$3", [
					ordem,
					ordem === 0,
					foto.id,
				]);
			return {
				dados: await galeria(client, parametro(req, "id")),
				urls: atuais.filter((foto) => ids.includes(foto.id)).map((foto) => foto.url),
			};
		});
		for (const url of resultado.urls ?? [])
			if (url.startsWith(PREFIXO))
				try {
					await arquivos.remover(url.slice(PREFIXO.length));
				} catch {
					console.error("Arquivo removido do cadastro; limpeza local pendente.");
				}
		return responder(res, resultado);
	} catch (erro) {
		next(erro);
	}
}
export { enviar, ordenar, remover, ler, renomear, removerLote };
