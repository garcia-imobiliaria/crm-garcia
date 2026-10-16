import { randomBytes } from "node:crypto";

import transacao from "../db/transacao";
import { unico } from "../db/unico";
import { gestao } from "../services/acessoImoveis";
import { salvarCaracteristicas, validarCaracteristicas } from "../services/caracteristicas";
import { enderecoObrigatorio } from "../services/complementosImovel";
import * as complementosImovel from "../services/complementosImovel";
import * as contatosVinculados from "../services/contatosVinculados";
import { validarDadosImovel, validarValoresFinalidade } from "../validacoes/imovel";
import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { DadosImovel, Imovel } from "../tipos";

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
				await client.query<EventoArquivo>("SELECT * FROM arquivo_eventos WHERE id=$1 FOR UPDATE", [
					parametro(req, "id"),
				])
			).rows[0];
			if (!evento || (!gestao(usuario) && evento.criado_por !== usuario.id))
				return { status: 404, mensagem: "Registro não encontrado." };
			const vinculado = evento.reaberto_imovel_id || evento.imovel_id;
			if (vinculado) {
				const i = (
					await client.query<Imovel>("SELECT * FROM imoveis WHERE id=$1 FOR UPDATE", [vinculado])
				).rows[0];
				if (!i || (!gestao(usuario) && i.criado_por !== usuario.id))
					return {
						status: 403,
						mensagem: "Somente a gestão ou o responsável pelo imóvel pode reabri-lo.",
					};
				if (req.body?.dados)
					return {
						status: 409,
						mensagem: "Este registro já possui cadastro vinculado. Abra a ficha para editar.",
					};
				if (!["disponivel", "reservado"].includes(i.status) || i.ativo === false)
					await client.query(
						"UPDATE imoveis SET status='disponivel',ativo=TRUE,publicado_site=FALSE,publicar_portais=FALSE WHERE id=$1",
						[i.id],
					);
				await client.query(
					"UPDATE arquivo_eventos SET reaberto_imovel_id=$2,reaberto_em=now() WHERE id=$1",
					[evento.id, i.id],
				);
				return { dados: { id: i.id } };
			}
			const v = validarDadosImovel(req.body?.dados, false),
				d = v.dados;
			const erros = [...v.erros, ...validarValoresFinalidade(d), ...enderecoObrigatorio(d)];
			erros.push(
				...(await validarCaracteristicas(client, d.caracteristicas ?? [], d)),
				...(await contatosVinculados.validar(client, d, usuario)),
				...(await complementosImovel.validarVinculos(client, d.dados_complementares)),
			);
			if (erros.length) return { status: 400, erros, mensagem: erros.join(" ") };
			const { fotos: novasFotos, caracteristicas = [], proprietarios, ...campos } = d;
			const fotos =
				novasFotos ?? (evento.dados.fotos ?? []).map((f) => (typeof f === "string" ? f : f.url));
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
			const i = unico(
				await client.query<{ id: string }>(
					`INSERT INTO imoveis(${colunas.join(",")}) VALUES(${colunas.map((_, n) => `$${n + 1}`).join(",")}) RETURNING id`,
					Object.values(campos),
				),
			);
			for (let n = 0; n < fotos.length; n++)
				await client.query(
					"INSERT INTO imovel_fotos(imovel_id,url,ordem,is_capa) VALUES($1,$2,$3,$4)",
					[i.id, fotos[n], n, n === 0],
				);
			await salvarCaracteristicas(client, i.id, caracteristicas);
			await contatosVinculados.salvarProprietarios(client, i.id, proprietarios);
			await client.query(
				"UPDATE arquivo_eventos SET reaberto_imovel_id=$2,reaberto_em=now() WHERE id=$1",
				[evento.id, i.id],
			);
			return { dados: i };
		});
		res.status(resultado.status || 200).json({ sucesso: !resultado.status, ...resultado });
	} catch (e) {
		next(e);
	}
}
export { reabrir };
