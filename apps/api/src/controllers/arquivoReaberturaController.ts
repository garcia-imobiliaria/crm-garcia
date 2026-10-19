import { randomBytes } from "node:crypto";

import { gestao } from "@crm/domain/acesso/acessoImoveis";
import { COLUNAS_ARQUIVO_EVENTO, COLUNAS_IMOVEL } from "@crm/domain/comum/colunas";
import transacao from "@crm/domain/comum/transacao";
import { unico } from "@crm/domain/comum/unico";
import { salvarCaracteristicas, validarCaracteristicas } from "@crm/domain/imoveis/caracteristicas";
import { enderecoObrigatorio } from "@crm/domain/imoveis/complementosImovel";
import * as complementosImovel from "@crm/domain/imoveis/complementosImovel";
import * as contatosVinculados from "@crm/domain/imoveis/contatosVinculados";
import { validarDadosImovel, validarValoresFinalidade } from "@crm/domain/imoveis/validacaoImovel";

import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { DadosImovel, Imovel } from "@crm/domain/comum/tipos";

interface EventoArquivo {
	id: string;
	imovel_id: string | null;
	reaberto_imovel_id: string | null;
	criado_por: string | null;
	dados: Omit<DadosImovel, "fotos"> & { fotos?: (string | { url: string })[] };
}

interface Resultado {
	status?: number;
	mensagem?: string;
	erros?: string[];
	dados?: { id: string };
}

/**
 * POST /arquivo/:id/reabrir: recria um imóvel a partir de um evento do Arquivo, com os dados revisados enviados.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function reabrir(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const evento = (
				await client.query<EventoArquivo>(
					`SELECT ${COLUNAS_ARQUIVO_EVENTO} FROM arquivo_eventos WHERE id=$1 FOR UPDATE`,
					[parametro(req, "id")],
				)
			).rows[0];
			if (!evento || (!gestao(usuario) && evento.criado_por !== usuario.id))
				return { status: 404, mensagem: "Registro não encontrado." };
			const vinculado = evento.reaberto_imovel_id || evento.imovel_id;
			if (vinculado) {
				const imovel = (
					await client.query<Imovel>(
						`SELECT ${COLUNAS_IMOVEL} FROM imoveis WHERE id=$1 FOR UPDATE`,
						[vinculado],
					)
				).rows[0];
				if (!imovel || (!gestao(usuario) && imovel.criado_por !== usuario.id))
					return {
						status: 403,
						mensagem: "Somente a gestão ou o responsável pelo imóvel pode reabri-lo.",
					};
				if (req.body?.dados)
					return {
						status: 409,
						mensagem: "Este registro já possui cadastro vinculado. Abra a ficha para editar.",
					};
				if (!["disponivel", "reservado"].includes(imovel.status) || imovel.ativo === false)
					await client.query(
						"UPDATE imoveis SET status='disponivel',ativo=TRUE,publicado_site=FALSE,publicar_portais=FALSE WHERE id=$1",
						[imovel.id],
					);
				await client.query(
					"UPDATE arquivo_eventos SET reaberto_imovel_id=$2,reaberto_em=now() WHERE id=$1",
					[evento.id, imovel.id],
				);
				return { dados: { id: imovel.id } };
			}
			const validacao = validarDadosImovel(req.body?.dados, false),
				dados = validacao.dados;
			const erros = [
				...validacao.erros,
				...validarValoresFinalidade(dados),
				...enderecoObrigatorio(dados),
			];
			erros.push(
				...(await validarCaracteristicas(client, dados.caracteristicas ?? [], dados)),
				...(await contatosVinculados.validar(client, dados, usuario)),
				...(await complementosImovel.validarVinculos(client, dados.dados_complementares)),
			);
			if (erros.length) return { status: 400, erros, mensagem: erros.join(" ") };
			const { fotos: novasFotos, caracteristicas = [], proprietarios, ...campos } = dados;
			const fotos =
				novasFotos ??
				(evento.dados.fotos ?? []).map((foto) => (typeof foto === "string" ? foto : foto.url));
			Object.assign(campos, {
				status: "disponivel",
				ativo: true,
				publicado_site: false,
				publicar_portais: false,
				destaque: false,
				criado_por: usuario.id,
				codigo_referencia: `IMV-${randomBytes(8).toString("hex").toUpperCase()}`,
			});
			const colunas = Object.keys(campos);
			const criado = unico(
				await client.query<{ id: string }>(
					`INSERT INTO imoveis(${colunas.join(",")}) VALUES(${colunas.map((_, posicao) => `$${posicao + 1}`).join(",")}) RETURNING id`,
					Object.values(campos),
				),
			);
			for (const [ordem, url] of fotos.entries())
				await client.query(
					"INSERT INTO imovel_fotos(imovel_id,url,ordem,is_capa) VALUES($1,$2,$3,$4)",
					[criado.id, url, ordem, ordem === 0],
				);
			await salvarCaracteristicas(client, criado.id, caracteristicas);
			await contatosVinculados.salvarProprietarios(client, criado.id, proprietarios);
			await client.query(
				"UPDATE arquivo_eventos SET reaberto_imovel_id=$2,reaberto_em=now() WHERE id=$1",
				[evento.id, criado.id],
			);
			return { dados: criado };
		});
		res.status(resultado.status || 200).json({ sucesso: !resultado.status, ...resultado });
	} catch (erro) {
		next(erro);
	}
}
export { reabrir };
