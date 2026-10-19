import * as arquivoSnapshot from "@crm/domain/arquivo/arquivoSnapshot";
import { COLUNAS_IMOVEL } from "@crm/domain/comum/colunas";
import transacao from "@crm/domain/comum/transacao";
import { CAMPOS } from "@crm/domain/imoveis/validacaoImovel";

import { parametro } from "../validacoes/parametros";

import { usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Imovel } from "@crm/domain/comum/tipos";

interface Resultado {
	status?: number;
	mensagem?: string;
	evento_id?: string;
	status_imovel?: string;
}

/**
 * POST /imoveis/:id/fechamento: registra a venda ou locação no Arquivo, atualiza o status e tira o imóvel do site e dos portais.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function fechar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const { modalidade, data_evento, valor, atualizado_em, comissao } = req.body || {};
		if (
			comissao != null &&
			(typeof comissao !== "number" ||
				!Number.isFinite(comissao) ||
				comissao < 0 ||
				comissao > 999999999999.99 ||
				Math.abs(comissao * 100 - Math.round(comissao * 100)) > 0.001)
		)
			return res.status(400).json({ sucesso: false, mensagem: "Comissão inválida." });
		const data =
			typeof data_evento === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data_evento) ?
				new Date(data_evento)
			:	null;
		const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
			new Date(),
		);
		if (
			!["venda", "aluguel"].includes(modalidade) ||
			!data ||
			!Number.isFinite(data.getTime()) ||
			data.toISOString().slice(0, 10) !== data_evento ||
			data_evento > hoje ||
			typeof valor !== "number" ||
			!Number.isFinite(valor) ||
			valor <= 0 ||
			valor > 999999999999.99 ||
			Math.abs(valor * 100 - Math.round(valor * 100)) > 0.01 ||
			typeof atualizado_em !== "string" ||
			!Number.isFinite(Date.parse(atualizado_em))
		) {
			return res.status(400).json({
				sucesso: false,
				mensagem:
					"Informe modalidade, data não futura, valor positivo com até duas casas decimais e a versão atual do imóvel.",
			});
		}
		const resultado = await transacao(async (client): Promise<Resultado> => {
			const { rows } = await client.query<Imovel>(
				`SELECT ${COLUNAS_IMOVEL} FROM imoveis WHERE id=$1 FOR UPDATE`,
				[parametro(req, "id")],
			);
			const imovel = rows[0];
			if (!imovel) return { status: 404, mensagem: "Imóvel não encontrado." };
			if (!["disponivel", "reservado"].includes(imovel.status) || imovel.ativo === false)
				return {
					status: 409,
					mensagem:
						"O imóvel precisa estar disponível ou em negociação para registrar um novo fechamento.",
				};
			if (new Date(imovel.atualizado_em as Date).getTime() !== Date.parse(atualizado_em))
				return {
					status: 409,
					mensagem: "O cadastro mudou. Atualize a página e confira os dados antes de fechar.",
				};
			if (!imovel.finalidade.split("_").includes(modalidade))
				return { status: 400, mensagem: "Esta modalidade não está habilitada no imóvel." };
			const status = modalidade === "venda" ? "vendido" : "alugado";
			// Snapshot independente: preço efetivo não sobrescreve o preço anunciado.
			// Não copiar dados operacionais privados, vínculos pessoais ou publicação.
			const dados: Record<string, unknown> = Object.fromEntries(
				CAMPOS.filter(
					(campo) =>
						campo in imovel &&
						![
							"dados_complementares",
							"publicado_site",
							"publicar_portais",
							"destaque",
							"visivel_corretores",
						].includes(campo),
				).map((campo) => [campo, imovel[campo]]),
			);
			dados.dados_complementares = Object.fromEntries(
				["area_construida", "uso"]
					.filter((campo) => imovel.dados_complementares?.[campo] != null)
					.map((campo) => [campo, imovel.dados_complementares?.[campo]]),
			);
			const codigos = (
				await client.query<{ caracteristica_codigo: string }>(
					"SELECT caracteristica_codigo FROM imovel_caracteristicas WHERE imovel_id=$1",
					[imovel.id],
				)
			).rows.map((linha) => linha.caracteristica_codigo);
			dados.caracteristicas = codigos;
			dados.caracteristicas_detalhes = await arquivoSnapshot.caracteristicas(client, codigos);
			dados.fotos = (
				await client.query(
					"SELECT url,titulo FROM imovel_fotos WHERE imovel_id=$1 ORDER BY is_capa DESC,ordem,id",
					[imovel.id],
				)
			).rows;
			dados.status = status;
			dados.finalidade = modalidade;
			for (const finalidade of ["venda", "aluguel", "temporada"])
				dados[`valor_${finalidade}`] = finalidade === modalidade ? valor : null;
			const evento = (
				await client.query(
					"INSERT INTO arquivo_eventos(imovel_id,dados,data_evento,origem,criado_por,comissao) VALUES($1,$2,$3,'imobiliaria',$4,$5) RETURNING id",
					[imovel.id, dados, data_evento, usuario.id, comissao ?? null],
				)
			).rows[0];
			await client.query(
				"UPDATE imoveis SET status=$2, publicado_site=FALSE, publicar_portais=FALSE, atualizado_em=clock_timestamp() WHERE id=$1",
				[imovel.id, status],
			);
			return { evento_id: evento.id, status_imovel: status };
		});
		return res.status(resultado.status || 201).json({ sucesso: !resultado.status, ...resultado });
	} catch (erro) {
		next(erro);
	}
}
export { fechar };
