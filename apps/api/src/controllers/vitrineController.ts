import path from "node:path";

import * as arquivos from "@crm/domain/armazenamento/arquivosLocais";
import pool from "@crm/domain/comum/pool";
import { campoDe } from "@crm/domain/comum/registro";
import { unico } from "@crm/domain/comum/unico";
import { regiaoPublica } from "@crm/domain/imoveis/regiaoPublica";

import { parametro } from "../validacoes/parametros";

import type { NextFunction, Request, Response } from "express";

import type { Imovel } from "@crm/domain/comum/tipos";

const elegivel =
	"i.publicado_site=TRUE AND i.ativo IS DISTINCT FROM FALSE AND i.status IN ('disponivel','reservado')";
const campos = [
	"id",
	"codigo_referencia",
	"titulo",
	"descricao",
	"tipo_imovel",
	"finalidade",
	"bairro",
	"cidade",
	"estado",
	"area_util",
	"area_total",
	"quartos",
	"suites",
	"banheiros",
	"vagas_garagem",
	"valor_condominio",
	"valor_iptu",
];

/** Linha de `imoveis` com fotos e características agregadas por `select`. */
export interface ImovelPublico extends Imovel {
	fotos: { url: string | null }[];
	caracteristicas: { nome: string }[];
}

/** Reduz o imóvel aos campos que a vitrine pública pode expor. */
function publico(imovel: ImovelPublico) {
	const saida: Record<string, unknown> = Object.fromEntries(
		campos.map((campo) => [campo, campoDe(imovel, campo)]),
	);
	saida.regiao = regiaoPublica(imovel);
	for (const finalidade of ["venda", "aluguel", "temporada"])
		saida[`valor_${finalidade}`] =
			(
				imovel.mostrar_valor_site === false ||
				campoDe(imovel.dados_complementares, `exibir_valor_${finalidade}`) === false
			) ?
				null
			:	campoDe(imovel, `valor_${finalidade}`);
	saida.fotos = (imovel.fotos || [])
		.map((foto) => ({
			url:
				foto.url?.startsWith("/api/arquivos/") ? foto.url.replace("/api/arquivos/", "/site/midia/")
				: /^https?:\/\//i.test(foto.url || "") ? foto.url
				: null,
		}))
		.filter((foto) => foto.url);
	saida.caracteristicas = (imovel.caracteristicas || []).map(
		(caracteristica) => caracteristica.nome,
	);
	return saida;
}
const select = `SELECT i.*, COALESCE((SELECT jsonb_agg(jsonb_build_object('url',f.url) ORDER BY f.is_capa DESC,f.ordem,f.id) FROM imovel_fotos f WHERE f.imovel_id=i.id),'[]') fotos, COALESCE((SELECT jsonb_agg(jsonb_build_object('nome',c.nome)) FROM caracteristicas c JOIN imovel_caracteristicas ic ON ic.caracteristica_codigo=c.codigo WHERE ic.imovel_id=i.id),'[]') caracteristicas FROM imoveis i`;

/** GET /publico/imoveis: busca pública dos imóveis publicados, sem dados privados nem endereço exato. */
async function listar(req: Request, res: Response, next: NextFunction) {
	try {
		// Os filtros abaixo rejeitam qualquer valor que não seja texto antes de usá-los.
		const consulta = req.query as Record<string, string | undefined>,
			params: unknown[] = [],
			where = [elegivel];
		const add = (sql: string, valor: unknown) => {
			params.push(valor);
			where.push(sql.replace("?", `$${params.length}`));
		};
		for (const filtro of ["busca", "finalidade", "tipo", "quartos", "max", "page", "regiao"])
			if (
				consulta[filtro] !== undefined &&
				(typeof consulta[filtro] !== "string" || consulta[filtro].length > 150)
			)
				return res.status(400).json({ mensagem: "Filtro inválido." });
		if (consulta.busca)
			add(
				"translate(lower(concat_ws(' ',i.titulo,i.bairro,i.cidade,i.codigo_referencia)), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc') LIKE ?",
				`%${consulta.busca
					.normalize("NFD")
					.replaceAll(/[\u0300-\u036f]/g, "")
					.toLowerCase()
					.replaceAll(/[\\%_]/g, "\\$&")}%`,
			);
		if (consulta.finalidade) {
			if (!["venda", "aluguel"].includes(consulta.finalidade))
				return res.status(400).json({ mensagem: "Modalidade inválida." });
			add("? = ANY(string_to_array(i.finalidade,'_'))", consulta.finalidade);
		}
		if (consulta.tipo)
			add(
				"translate(replace(lower(i.tipo_imovel),'_',' '),'áàâãéêíóôõúüç','aaaaeeiooouuc') = ?",
				consulta.tipo
					.normalize("NFD")
					.replaceAll(/[\u0300-\u036f]/g, "")
					.toLowerCase()
					.replaceAll("_", " "),
			);
		if (consulta.quartos) {
			if (!/^[1-9]$/.test(consulta.quartos))
				return res.status(400).json({ mensagem: "Quartos inválidos." });
			add("i.quartos >= ?", Number(consulta.quartos));
		}
		if (consulta.max) {
			if (!/^\d{1,12}$/.test(consulta.max) || !consulta.finalidade)
				return res.status(400).json({ mensagem: "Selecione a modalidade e um valor válido." });
			where.push("i.mostrar_valor_site IS DISTINCT FROM FALSE");
			where.push(
				`(i.dados_complementares->>'exibir_valor_${consulta.finalidade}') IS DISTINCT FROM 'false'`,
			);
			add(`i.valor_${consulta.finalidade} <= ?`, Number(consulta.max));
		}
		const page = Number(consulta.page || 1);
		if (!Number.isInteger(page) || page < 1 || page > 10000)
			return res.status(400).json({ mensagem: "Página inválida." });
		const regioesBrutas = await pool.query<
			Pick<Imovel, "latitude" | "longitude" | "bairro" | "cidade">
		>(
			`SELECT i.latitude,i.longitude,i.bairro,i.cidade FROM imoveis i WHERE ${where.join(" AND ")}`,
			params,
		);
		const grupos = new Map<
			string,
			NonNullable<ReturnType<typeof regiaoPublica>> & { quantidade: number; bairros: string[] }
		>();
		for (const linha of regioesBrutas.rows) {
			const regiao = regiaoPublica(linha);
			if (!regiao) continue;
			const atual = grupos.get(regiao.codigo) ?? { ...regiao, quantidade: 0, bairros: [] };
			atual.quantidade++;
			const nome = [linha.bairro, linha.cidade].filter(Boolean).join(" · ");
			if (!atual.bairros.includes(nome)) atual.bairros.push(nome);
			grupos.set(regiao.codigo, atual);
		}
		if (consulta.regiao) {
			if (!/^-?\d{1,5}:-?\d{1,5}$/.test(consulta.regiao))
				return res.status(400).json({ mensagem: "Região inválida." });
			const [latitude, longitude] = consulta.regiao.split(":").map(Number);
			add("floor(i.latitude * 100) = ?", latitude);
			add("floor(i.longitude * 100) = ?", longitude);
		}
		const filtro = ` WHERE ${where.join(" AND ")}`,
			total = Number(
				unico(
					await pool.query<{ count: string }>(`SELECT count(*) FROM imoveis i${filtro}`, params),
				).count,
			);
		const resultado = await pool.query<ImovelPublico>(
			`${select + filtro} ORDER BY i.criado_em DESC,i.id LIMIT 12 OFFSET $${params.length + 1}`,
			[...params, (page - 1) * 12],
		);
		const tipos = (
			await pool.query<{ tipo_imovel: string }>(
				`SELECT DISTINCT i.tipo_imovel FROM imoveis i WHERE ${elegivel} ORDER BY i.tipo_imovel`,
			)
		).rows.map((imovel) => imovel.tipo_imovel);
		res.json({
			dados: resultado.rows.map(publico),
			tipos,
			regioes: [...grupos.values()],
			total,
			page,
			paginas: Math.ceil(total / 12),
		});
	} catch (erro) {
		next(erro);
	}
}

/** GET /publico/imoveis/:id: ficha pública de um imóvel publicado. */
async function buscar(req: Request, res: Response, next: NextFunction) {
	try {
		if (!/^[0-9a-f-]{36}$/i.test(parametro(req, "id"))) return res.status(404).end();
		const resultado = await pool.query<ImovelPublico>(`${select} WHERE ${elegivel} AND i.id=$1`, [
			parametro(req, "id"),
		]);
		if (!resultado.rows[0]) return res.status(404).end();
		res.json({ dados: publico(resultado.rows[0]) });
	} catch (erro) {
		next(erro);
	}
}

/** GET /publico/fotos/:nome: serve uma foto de imóvel publicado. */
async function foto(req: Request, res: Response, next: NextFunction) {
	try {
		if (!arquivos.nomeValido(parametro(req, "nome"))) return res.status(404).end();
		const resultado = await pool.query(
			`SELECT 1 FROM imovel_fotos f JOIN imoveis i ON i.id=f.imovel_id WHERE ${elegivel} AND f.url=$1 LIMIT 1`,
			[`/api/arquivos/${parametro(req, "nome")}`],
		);
		if (!resultado.rowCount) return res.status(404).end();
		res.set("Cache-Control", "no-store");
		res.sendFile(path.join(arquivos.raiz(), parametro(req, "nome")), (erro) => {
			if (erro && !res.headersSent) res.status(404).end();
		});
	} catch (erro) {
		next(erro);
	}
}
export { listar, buscar, foto, publico };
