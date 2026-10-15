import type { Request, Response, NextFunction } from "express";
import pool from "../db/pool";
import type { Imovel } from "../tipos";
import path from "node:path";
import * as arquivos from "../services/arquivosLocais";
import { regiaoPublica } from "../services/regiaoPublica";
import { parametro } from "../validacoes/parametros";
import { unico } from "../db/unico";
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
function publico(i: ImovelPublico) {
	const d: Record<string, unknown> = Object.fromEntries(campos.map((c) => [c, i[c]]));
	d.regiao = regiaoPublica(i);
	for (const c of ["venda", "aluguel", "temporada"])
		d["valor_" + c] =
			i.mostrar_valor_site === false || i.dados_complementares?.["exibir_valor_" + c] === false
				? null
				: i["valor_" + c];
	d.fotos = (i.fotos || [])
		.map((f) => ({
			url: f.url?.startsWith("/api/arquivos/")
				? f.url.replace("/api/arquivos/", "/site/midia/")
				: /^https?:\/\//i.test(f.url || "")
					? f.url
					: null,
		}))
		.filter((f) => f.url);
	d.caracteristicas = (i.caracteristicas || []).map((c) => c.nome);
	return d;
}
const select = `SELECT i.*, COALESCE((SELECT jsonb_agg(jsonb_build_object('url',f.url) ORDER BY f.is_capa DESC,f.ordem,f.id) FROM imovel_fotos f WHERE f.imovel_id=i.id),'[]') fotos, COALESCE((SELECT jsonb_agg(jsonb_build_object('nome',c.nome)) FROM caracteristicas c JOIN imovel_caracteristicas ic ON ic.caracteristica_codigo=c.codigo WHERE ic.imovel_id=i.id),'[]') caracteristicas FROM imoveis i`;

/** GET /publico/imoveis: busca pública dos imóveis publicados, sem dados privados nem endereço exato. */
async function listar(req: Request, res: Response, next: NextFunction) {
	try {
		// Os filtros abaixo rejeitam qualquer valor que não seja texto antes de usá-los.
		const q = req.query as Record<string, string | undefined>,
			params: unknown[] = [],
			where = [elegivel];
		const add = (sql: string, v: unknown) => {
			params.push(v);
			where.push(sql.replace("?", `$${params.length}`));
		};
		for (const k of ["busca", "finalidade", "tipo", "quartos", "max", "page", "regiao"])
			if (q[k] !== undefined && (typeof q[k] !== "string" || q[k].length > 150))
				return res.status(400).json({ mensagem: "Filtro inválido." });
		if (q.busca)
			add(
				"translate(lower(concat_ws(' ',i.titulo,i.bairro,i.cidade,i.codigo_referencia)), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc') LIKE ?",
				"%" +
					q.busca
						.normalize("NFD")
						.replace(/[\u0300-\u036f]/g, "")
						.toLowerCase()
						.replace(/[\\%_]/g, "\\$&") +
					"%",
			);
		if (q.finalidade) {
			if (!["venda", "aluguel"].includes(q.finalidade))
				return res.status(400).json({ mensagem: "Modalidade inválida." });
			add("? = ANY(string_to_array(i.finalidade,'_'))", q.finalidade);
		}
		if (q.tipo)
			add(
				"translate(replace(lower(i.tipo_imovel),'_',' '),'áàâãéêíóôõúüç','aaaaeeiooouuc') = ?",
				q.tipo
					.normalize("NFD")
					.replace(/[\u0300-\u036f]/g, "")
					.toLowerCase()
					.replaceAll("_", " "),
			);
		if (q.quartos) {
			if (!/^[1-9]$/.test(q.quartos))
				return res.status(400).json({ mensagem: "Quartos inválidos." });
			add("i.quartos >= ?", Number(q.quartos));
		}
		if (q.max) {
			if (!/^\d{1,12}$/.test(q.max) || !q.finalidade)
				return res.status(400).json({ mensagem: "Selecione a modalidade e um valor válido." });
			where.push("i.mostrar_valor_site IS DISTINCT FROM FALSE");
			where.push(
				`(i.dados_complementares->>'exibir_valor_${q.finalidade}') IS DISTINCT FROM 'false'`,
			);
			add(`i.valor_${q.finalidade} <= ?`, Number(q.max));
		}
		const page = Number(q.page || 1);
		if (!Number.isInteger(page) || page < 1 || page > 10000)
			return res.status(400).json({ mensagem: "Página inválida." });
		const regioesBrutas = await pool.query<
			Pick<Imovel, "latitude" | "longitude" | "bairro" | "cidade">
		>(
			"SELECT i.latitude,i.longitude,i.bairro,i.cidade FROM imoveis i WHERE " + where.join(" AND "),
			params,
		);
		const grupos = new Map<
			string,
			NonNullable<ReturnType<typeof regiaoPublica>> & { quantidade: number; bairros: string[] }
		>();
		for (const i of regioesBrutas.rows) {
			const g = regiaoPublica(i);
			if (!g) continue;
			const atual = grupos.get(g.codigo) ?? { ...g, quantidade: 0, bairros: [] };
			atual.quantidade++;
			const nome = [i.bairro, i.cidade].filter(Boolean).join(" · ");
			if (!atual.bairros.includes(nome)) atual.bairros.push(nome);
			grupos.set(g.codigo, atual);
		}
		if (q.regiao) {
			if (!/^-?\d{1,5}:-?\d{1,5}$/.test(q.regiao))
				return res.status(400).json({ mensagem: "Região inválida." });
			const [y, x] = q.regiao.split(":").map(Number);
			add("floor(i.latitude * 100) = ?", y);
			add("floor(i.longitude * 100) = ?", x);
		}
		const filtro = " WHERE " + where.join(" AND "),
			total = Number(
				unico(
					await pool.query<{ count: string }>("SELECT count(*) FROM imoveis i" + filtro, params),
				).count,
			);
		const r = await pool.query<ImovelPublico>(
			select + filtro + ` ORDER BY i.criado_em DESC,i.id LIMIT 12 OFFSET $${params.length + 1}`,
			[...params, (page - 1) * 12],
		);
		const tipos = (
			await pool.query<{ tipo_imovel: string }>(
				`SELECT DISTINCT i.tipo_imovel FROM imoveis i WHERE ${elegivel} ORDER BY i.tipo_imovel`,
			)
		).rows.map((i) => i.tipo_imovel);
		res.json({
			dados: r.rows.map(publico),
			tipos,
			regioes: [...grupos.values()],
			total,
			page,
			paginas: Math.ceil(total / 12),
		});
	} catch (e) {
		next(e);
	}
}

/** GET /publico/imoveis/:id: ficha pública de um imóvel publicado. */
async function buscar(req: Request, res: Response, next: NextFunction) {
	try {
		if (!/^[0-9a-f-]{36}$/i.test(parametro(req, "id"))) return res.status(404).end();
		const r = await pool.query<ImovelPublico>(select + ` WHERE ${elegivel} AND i.id=$1`, [
			parametro(req, "id"),
		]);
		if (!r.rows[0]) return res.status(404).end();
		res.json({ dados: publico(r.rows[0]) });
	} catch (e) {
		next(e);
	}
}

/** GET /publico/fotos/:nome: serve uma foto de imóvel publicado. */
async function foto(req: Request, res: Response, next: NextFunction) {
	try {
		if (!arquivos.nomeValido(parametro(req, "nome"))) return res.status(404).end();
		const r = await pool.query(
			`SELECT 1 FROM imovel_fotos f JOIN imoveis i ON i.id=f.imovel_id WHERE ${elegivel} AND f.url=$1 LIMIT 1`,
			["/api/arquivos/" + parametro(req, "nome")],
		);
		if (!r.rowCount) return res.status(404).end();
		res.set("Cache-Control", "no-store");
		res.sendFile(path.join(arquivos.raiz(), parametro(req, "nome")), (e) => {
			if (e && !res.headersSent) res.status(404).end();
		});
	} catch (e) {
		next(e);
	}
}
export { listar, buscar, foto, publico };
