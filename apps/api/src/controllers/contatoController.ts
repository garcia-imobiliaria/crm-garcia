import type { Request, Response, NextFunction } from "express";
import { comoErro, usuarioDe } from "./erros";
import type { Executor, Usuario } from "../tipos";
import pool from "../db/pool";
import transacao from "../db/transacao";
import { gestao, podeVer } from "../services/acessoImoveis";
import { filtro } from "../services/acessoContatos";
import { parametro, parametroOpcional } from "../validacoes/parametros";
const PAPEIS = [
	"lead",
	"proprietario",
	"inquilino",
	"fiador",
	"comprador",
	"corretor",
	"captador",
	"outro",
];

/** Linha de `contatos`; só `id` é lida pelo controller, o restante segue para a resposta. */
interface Contato {
	id: string;
	[campo: string]: unknown;
}

/** Campos de contato aceitos no corpo da requisição, já com os tipos que a validação garante. */
interface DadosContato {
	nome?: string;
	telefone?: string | null;
	email?: string | null;
	cpf?: string | null;
	cnpj?: string | null;
	rg?: string | null;
	conjuge_nome?: string | null;
	tipo_pessoa?: string;
	papeis?: string[];
}
const TAMANHO_MAXIMO = {
	telefone: 30,
	email: 150,
	cpf: 20,
	cnpj: 20,
	rg: 30,
	conjuge_nome: 160,
} as const;
const CAMPOS = [
	"nome",
	"telefone",
	"email",
	"tipo_pessoa",
	"cpf",
	"cnpj",
	"rg",
	"papeis",
	"conjuge_nome",
];
const papeisSql = `ARRAY(SELECT DISTINCT papel FROM (
 SELECT unnest(c.papeis) papel UNION ALL SELECT 'proprietario' WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.contato_id=c.id)
 UNION ALL SELECT 'captador' WHERE EXISTS(SELECT 1 FROM imoveis i WHERE i.dados_complementares->>'captador_contato_id'=c.id::text)
 UNION ALL SELECT 'corretor' WHERE EXISTS(SELECT 1 FROM imoveis i WHERE i.dados_complementares->'corretores' ? c.id::text)
 UNION ALL SELECT ci.papel FROM contato_imoveis ci WHERE ci.contato_id=c.id) p ORDER BY papel)`;
const conflitosSql = `ARRAY(SELECT k FROM unnest(ARRAY['telefone','email','cpf','cnpj','rg']) k WHERE contato_chave(k,to_jsonb(c)->>k) IS NOT NULL AND EXISTS(SELECT 1 FROM contatos outro WHERE outro.id<>c.id AND contato_chave(k,to_jsonb(outro)->>k)=contato_chave(k,to_jsonb(c)->>k)))`;
async function acessivel(
	client: Executor,
	usuario: Usuario,
	id: string,
): Promise<Contato | undefined> {
	return (
		await client.query<Contato>(
			`SELECT c.* FROM contatos c WHERE c.id=$1 AND ${filtro(usuario, "c", "$2")}`,
			gestao(usuario) ? [id] : [id, usuario.id],
		)
	).rows[0];
}

/**
 * GET /contatos: busca paginada de contatos acessíveis ao usuário.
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
		const tipo = String(req.query.tipo || ""),
			busca = String(req.query.busca || "").trim(),
			page = Number(req.query.page || 1);
		if (
			busca.length > 150 ||
			!Number.isInteger(page) ||
			page < 1 ||
			page > 10000 ||
			(tipo && !["recentes", "duplicados", ...PAPEIS].includes(tipo))
		)
			return res.status(400).json({ sucesso: false, mensagem: "Filtro de contatos inválido." });
		const valores = gestao(usuario) ? [] : [usuario.id];
		let where = filtro(usuario);
		if (busca) {
			valores.push("%" + busca + "%");
			const n = valores.length;
			where += ` AND (c.nome ILIKE $${n} OR c.email ILIKE $${n} OR c.telefone ILIKE $${n})`;
		}
		if (tipo === "recentes") where += " AND c.criado_em>=now()-interval '30 days'";
		else if (tipo === "duplicados") where += ` AND cardinality(${conflitosSql})>0`;
		else if (tipo) {
			valores.push(tipo);
			where += ` AND $${valores.length}=ANY(${papeisSql})`;
		}
		const total = (
			await pool.query(`SELECT count(*)::int n FROM contatos c WHERE ${where}`, valores)
		).rows[0].n;
		const r = await pool.query(
			`SELECT c.id,c.nome,c.email,c.telefone,c.tipo_pessoa,c.criado_em,${papeisSql} papeis,${conflitosSql} conflitos FROM contatos c WHERE ${where} ORDER BY lower(c.nome),c.id LIMIT 50 OFFSET $${valores.length + 1}`,
			[...valores, (page - 1) * 50],
		);
		res.json({ sucesso: true, dados: r.rows, total, page, total_paginas: Math.ceil(total / 50) });
	} catch (e) {
		next(e);
	}
}

/**
 * GET /contatos/:id: ficha do contato com vínculos e histórico.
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
		const c = await acessivel(pool, usuario, parametro(req, "id"));
		if (!c) return res.status(404).json({ sucesso: false, mensagem: "Contato não encontrado." });
		const meta = (
			await pool.query(
				`SELECT ${papeisSql} papeis_efetivos,${conflitosSql} conflitos FROM contatos c WHERE c.id=$1`,
				[c.id],
			)
		).rows[0];
		const relacionados = await pool.query(
			`SELECT i.id,i.titulo,i.tipo_imovel,i.codigo_referencia,i.status,i.bairro,i.cidade,i.criado_por,i.visivel_corretores,
 ARRAY(SELECT DISTINCT papel FROM(SELECT 'proprietario' papel WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.imovel_id=i.id AND ip.contato_id=$1)
 UNION ALL SELECT 'captador' WHERE i.dados_complementares->>'captador_contato_id'=$1::text
 UNION ALL SELECT 'corretor' WHERE i.dados_complementares->'corretores' ? $1::text
 UNION ALL SELECT ci.papel FROM contato_imoveis ci WHERE ci.imovel_id=i.id AND ci.contato_id=$1) v) papeis
 FROM imoveis i WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.imovel_id=i.id AND ip.contato_id=$1) OR i.dados_complementares->>'captador_contato_id'=$1::text OR i.dados_complementares->'corretores' ? $1::text OR EXISTS(SELECT 1 FROM contato_imoveis ci WHERE ci.imovel_id=i.id AND ci.contato_id=$1)`,
			[c.id],
		);
		const imoveis = relacionados.rows
			.filter((i) => podeVer(usuario, i))
			.map(({ criado_por, visivel_corretores, ...i }) => i);
		const historico = (
			await pool.query(
				"SELECT id,campos,texto,criado_em FROM contato_historico WHERE contato_id=$1 ORDER BY criado_em DESC,id DESC LIMIT 100",
				[c.id],
			)
		).rows;
		res.json({ sucesso: true, dados: { ...c, ...meta, imoveis, historico } });
	} catch (e) {
		next(e);
	}
}

/**
 * POST /contatos e PUT /contatos/:id: cria ou edita um contato, rejeitando duplicidades normalizadas.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function salvar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const b = req.body || {};
		if (!b || Array.isArray(b))
			return res.status(400).json({ sucesso: false, mensagem: "Dados inválidos." });
		const d: DadosContato = {};
		for (const k of CAMPOS) if (Object.hasOwn(b, k)) (d as Record<string, unknown>)[k] = b[k];
		if (typeof d.nome !== "string" || d.nome.trim().length < 2 || d.nome.length > 160)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Informe um nome entre 2 e 160 caracteres." });
		d.nome = d.nome.trim();
		for (const k of Object.keys(TAMANHO_MAXIMO) as (keyof typeof TAMANHO_MAXIMO)[])
			if (Object.hasOwn(d, k)) {
				if (d[k] != null && typeof d[k] !== "string")
					return res.status(400).json({ sucesso: false, mensagem: `${k}: texto inválido.` });
				d[k] = d[k]?.trim() || null;
				if ((d[k]?.length ?? 0) > TAMANHO_MAXIMO[k])
					return res.status(400).json({ sucesso: false, mensagem: `${k}: texto muito longo.` });
			}
		if (
			(d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) ||
			(d.telefone && !/^[+()\d\s.-]{8,30}$/.test(d.telefone)) ||
			(d.cpf && !/^\d{11}$/.test(d.cpf.replace(/[.\s-]/g, ""))) ||
			(d.cnpj && !/^[A-Z0-9]{14}$/i.test(d.cnpj.replace(/[./\s-]/g, ""))) ||
			(d.rg && !/^[A-Z0-9]{2,20}$/i.test(d.rg.replace(/[.\s-]/g, "")))
		)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Revise telefone, e-mail e documentos." });
		if (
			(d.tipo_pessoa !== undefined && !["fisica", "juridica"].includes(d.tipo_pessoa)) ||
			(d.papeis !== undefined &&
				(!Array.isArray(d.papeis) ||
					d.papeis.some((p) => !PAPEIS.includes(p)) ||
					new Set(d.papeis).size !== d.papeis.length))
		)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Tipo de pessoa ou perfil inválido." });
		const id = parametroOpcional(req, "id");
		const r = await transacao(async (client): Promise<Contato | null | undefined> => {
			if (id && !(await acessivel(client, usuario, id))) return null;
			const colunas = Object.keys(d);
			if (id)
				return (
					await client.query(
						`UPDATE contatos SET ${colunas.map((k, n) => `${k}=$${n + 1}`).join(",")} WHERE id=$${colunas.length + 1} RETURNING *`,
						[...Object.values(d), id],
					)
				).rows[0];
			return (
				await client.query(
					`INSERT INTO contatos(${colunas.join(",")},criado_por) VALUES(${colunas.map((_, n) => `$${n + 1}`).join(",")},$${colunas.length + 1}) RETURNING *`,
					[...Object.values(d), usuario.id],
				)
			).rows[0];
		});
		if (!r) return res.status(404).json({ sucesso: false, mensagem: "Contato não encontrado." });
		res.status(id ? 200 : 201).json({ sucesso: true, dados: r });
	} catch (e) {
		const { code, constraint } = comoErro(e);
		if (code === "23505" && constraint?.startsWith("contatos_duplicado_"))
			return res.status(409).json({
				sucesso: false,
				mensagem: `Já existe um contato com este ${constraint.replace("contatos_duplicado_", "")}. Revise o contato existente com a gestão.`,
			});
		next(e);
	}
}

/**
 * POST /contatos/:id/historico: registra uma anotação no histórico do contato.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function historico(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const texto = req.body?.texto;
		if (typeof texto !== "string" || !texto.trim() || texto.length > 2000)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Escreva uma atividade com até 2.000 caracteres." });
		if (!(await acessivel(pool, usuario, parametro(req, "id"))))
			return res.status(404).json({ sucesso: false, mensagem: "Contato não encontrado." });
		await pool.query(
			"INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)",
			[parametro(req, "id"), texto.trim(), usuario.id],
		);
		res.status(201).json({ sucesso: true });
	} catch (e) {
		next(e);
	}
}

/**
 * POST /contatos/:id/vinculos: vincula ou desvincula o contato de um imóvel num papel.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function vincular(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const { imovel_id, papel } = req.body || {};
		if (
			!/^[a-f0-9-]{36}$/i.test(imovel_id || "") ||
			!["inquilino", "fiador", "interessado", "comprador"].includes(papel)
		)
			return res.status(400).json({ sucesso: false, mensagem: "Vínculo inválido." });
		const ok = await transacao(async (client) => {
			if (!(await acessivel(client, usuario, parametro(req, "id")))) return false;
			const i = (await client.query("SELECT * FROM imoveis WHERE id=$1", [imovel_id])).rows[0];
			if (!i || (!gestao(usuario) && i.criado_por !== usuario.id)) return false;
			if (req.body.remover === true)
				await client.query(
					"DELETE FROM contato_imoveis WHERE contato_id=$1 AND imovel_id=$2 AND papel=$3",
					[parametro(req, "id"), imovel_id, papel],
				);
			else
				await client.query(
					"INSERT INTO contato_imoveis(contato_id,imovel_id,papel) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
					[parametro(req, "id"), imovel_id, papel],
				);
			await client.query(
				"INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)",
				[
					parametro(req, "id"),
					`${req.body.remover === true ? "Remoção" : "Inclusão"} de vínculo ${papel} · imóvel ${i.codigo_referencia}`,
					usuario.id,
				],
			);
			return true;
		});
		res.status(ok ? 200 : 404).json({
			sucesso: ok,
			mensagem: ok ? "Vínculo atualizado." : "Contato ou imóvel sem acesso.",
		});
	} catch (e) {
		next(e);
	}
}
export { listar, detalhe, salvar, historico, vincular };
