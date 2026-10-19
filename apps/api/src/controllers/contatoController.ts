import { filtro, gerenciaAcesso, parametrosFiltro } from "@crm/domain/acesso/acessoContatos";
import { gestao, podeVer } from "@crm/domain/acesso/acessoImoveis";
import pool from "@crm/domain/comum/pool";
import transacao from "@crm/domain/comum/transacao";
import { alteraRestritos, semRestritos, validarExtras } from "@crm/domain/contatos/cadastroContato";
import { contactRelationInput } from "@crm/shared";

import { parametro, parametroOpcional } from "../validacoes/parametros";

import { comoErro, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

import type { Executor, Usuario } from "@crm/domain/comum/tipos";
import type { ExtrasContato } from "@crm/domain/contatos/cadastroContato";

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
interface DadosContato extends ExtrasContato {
	nome?: string;
	telefone?: string | null;
	email?: string | null;
	cpf?: string | null;
	cnpj?: string | null;
	rg?: string | null;
	conjuge_nome?: string | null;
	tipo_pessoa?: string;
}
const TAMANHO_MAXIMO = {
	telefone: 30,
	email: 150,
	cpf: 20,
	cnpj: 20,
	rg: 30,
	conjuge_nome: 160,
} as const;

/** Colunas simples gravadas pelo formulário. Papéis não: vêm dos vínculos (e `lead` das importações). */
const CAMPOS = ["nome", "telefone", "email", "tipo_pessoa", "cpf", "cnpj", "rg", "conjuge_nome"];

/** Papéis efetivos: `lead` gravado no contato e os derivados de vínculos com imóveis. */
const papeisSql = `ARRAY(SELECT DISTINCT papel FROM (
 SELECT 'lead' papel WHERE 'lead'=ANY(c.papeis) UNION ALL SELECT 'proprietario' WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.contato_id=c.id)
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
			valores.push(`%${busca}%`);
			const posicaoBusca = valores.length;
			where += ` AND (c.nome ILIKE $${posicaoBusca} OR c.email ILIKE $${posicaoBusca} OR c.telefone ILIKE $${posicaoBusca})`;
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
		const resultado = await pool.query(
			`SELECT c.id,c.nome,c.email,c.telefone,c.tipo_pessoa,c.criado_em,EXISTS(SELECT 1 FROM contato_fotos f WHERE f.contato_id=c.id) tem_foto,EXISTS(SELECT 1 FROM contato_conjuges cj WHERE cj.contato_id=c.id) possui_conjuge,${papeisSql} papeis,${conflitosSql} conflitos FROM contatos c WHERE ${where} ORDER BY lower(c.nome),c.id LIMIT 50 OFFSET $${valores.length + 1}`,
			[...valores, (page - 1) * 50],
		);
		res.json({
			sucesso: true,
			dados: resultado.rows,
			total,
			page,
			total_paginas: Math.ceil(total / 50),
		});
	} catch (erro) {
		next(erro);
	}
}

/**
 * GET /contatos/:id: ficha do contato com vínculos, histórico e vínculos pessoais. Dados bancários
 * e listas de acesso só vão para a gestão e para o criador.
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
		const contato = await acessivel(pool, usuario, parametro(req, "id"));
		if (!contato)
			return res.status(404).json({ sucesso: false, mensagem: "Contato não encontrado." });
		const meta = (
			await pool.query(
				`SELECT ${papeisSql} papeis_efetivos,${conflitosSql} conflitos FROM contatos c WHERE c.id=$1`,
				[contato.id],
			)
		).rows[0];
		const relacionados = await pool.query(
			`SELECT i.id,i.titulo,i.tipo_imovel,i.codigo_referencia,i.status,i.bairro,i.cidade,i.criado_por,i.visivel_corretores,
 ARRAY(SELECT DISTINCT papel FROM(SELECT 'proprietario' papel WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.imovel_id=i.id AND ip.contato_id=$1)
 UNION ALL SELECT 'captador' WHERE i.dados_complementares->>'captador_contato_id'=$1::text
 UNION ALL SELECT 'corretor' WHERE i.dados_complementares->'corretores' ? $1::text
 UNION ALL SELECT ci.papel FROM contato_imoveis ci WHERE ci.imovel_id=i.id AND ci.contato_id=$1) v) papeis
 FROM imoveis i WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.imovel_id=i.id AND ip.contato_id=$1) OR i.dados_complementares->>'captador_contato_id'=$1::text OR i.dados_complementares->'corretores' ? $1::text OR EXISTS(SELECT 1 FROM contato_imoveis ci WHERE ci.imovel_id=i.id AND ci.contato_id=$1)`,
			[contato.id],
		);
		const imoveis = relacionados.rows
			.filter((imovel) => podeVer(usuario, imovel))
			.map(({ criado_por, visivel_corretores, ...publico }) => publico);
		const historico = (
			await pool.query(
				"SELECT id,campos,texto,criado_em FROM contato_historico WHERE contato_id=$1 ORDER BY criado_em DESC,id DESC LIMIT 100",
				[contato.id],
			)
		).rows;
		const relacoes = (
			await pool.query(
				`SELECT r.id,r.tipo,r.origem,r.destino,c.id contato_id,c.nome,c.sexo FROM contato_relacoes r JOIN contatos c ON c.id=CASE WHEN r.origem=$1 THEN r.destino ELSE r.origem END WHERE (r.origem=$1 OR r.destino=$1) AND ${filtro(usuario, "c", "$2")} ORDER BY lower(c.nome),r.id`,
				[contato.id, ...parametrosFiltro(usuario)],
			)
		).rows;
		const tem_foto =
			(await pool.query("SELECT 1 FROM contato_fotos WHERE contato_id=$1", [contato.id]))
				.rowCount !== 0;
		const gerenciar_acesso = gerenciaAcesso(usuario, contato.criado_por);
		res.json({
			sucesso: true,
			dados: {
				...(gerenciar_acesso ? contato : semRestritos(contato)),
				...meta,
				imoveis,
				historico,
				relacoes,
				gerenciar_acesso,
				tem_foto,
			},
		});
	} catch (erro) {
		next(erro);
	}
}

/**
 * POST /contatos e PUT /contatos/:id: cria ou edita um contato, rejeitando duplicidades normalizadas.
 * Privacidade, acessos e dados bancários só mudam pela gestão ou pelo criador.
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
		const corpo = req.body || {};
		if (!corpo || Array.isArray(corpo))
			return res.status(400).json({ sucesso: false, mensagem: "Dados inválidos." });
		const dados: DadosContato = {};
		for (const campo of CAMPOS)
			if (Object.hasOwn(corpo, campo)) (dados as Record<string, unknown>)[campo] = corpo[campo];
		if (typeof dados.nome !== "string" || dados.nome.trim().length < 2 || dados.nome.length > 160)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Informe um nome entre 2 e 160 caracteres." });
		dados.nome = dados.nome.trim();
		for (const campo of Object.keys(TAMANHO_MAXIMO) as (keyof typeof TAMANHO_MAXIMO)[])
			if (Object.hasOwn(dados, campo)) {
				if (dados[campo] != null && typeof dados[campo] !== "string")
					return res.status(400).json({ sucesso: false, mensagem: `${campo}: texto inválido.` });
				dados[campo] = dados[campo]?.trim() || null;
				if ((dados[campo]?.length ?? 0) > TAMANHO_MAXIMO[campo])
					return res.status(400).json({ sucesso: false, mensagem: `${campo}: texto muito longo.` });
			}
		if (
			(dados.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) ||
			(dados.telefone && !/^[+()\d\s.-]{8,30}$/.test(dados.telefone)) ||
			(dados.cpf && !/^\d{11}$/.test(dados.cpf.replaceAll(/[.\s-]/g, ""))) ||
			(dados.cnpj && !/^[A-Z0-9]{14}$/i.test(dados.cnpj.replaceAll(/[./\s-]/g, ""))) ||
			(dados.rg && !/^[A-Z0-9]{2,20}$/i.test(dados.rg.replaceAll(/[.\s-]/g, "")))
		)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Revise telefone, e-mail e documentos." });
		if (dados.tipo_pessoa !== undefined && !["fisica", "juridica"].includes(dados.tipo_pessoa))
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Tipo de pessoa ou perfil inválido." });
		const extras = validarExtras(corpo);
		if (!extras.ok) return res.status(400).json({ sucesso: false, mensagem: extras.mensagem });
		Object.assign(dados, extras.dados);
		const id = parametroOpcional(req, "id");
		const resultado = await transacao(
			async (
				client,
			): Promise<Contato | { status: number; mensagem: string } | null | undefined> => {
				const atual = id ? await acessivel(client, usuario, id) : undefined;
				if (id && !atual) return null;
				if (atual && !gerenciaAcesso(usuario, atual.criado_por) && alteraRestritos(dados, atual))
					return {
						status: 403,
						mensagem: "Somente o responsável ou a gestão altera privacidade e dados bancários.",
					};
				const ids = [...(dados.acesso_usuarios ?? []), ...(dados.bloqueados ?? [])];
				if (
					ids.length &&
					(
						await client.query(
							"SELECT id FROM usuarios WHERE id=ANY($1::uuid[]) AND perfil IN ('administrador','gerente','corretor')",
							[ids],
						)
					).rowCount !== new Set(ids).size
				)
					return { status: 400, mensagem: "Usuário de acesso inválido." };
				const colunas = Object.keys(dados);
				if (id)
					return (
						await client.query<Contato>(
							`UPDATE contatos SET ${colunas.map((coluna, posicao) => `${coluna}=$${posicao + 1}`).join(",")} WHERE id=$${colunas.length + 1} RETURNING *`,
							[...Object.values(dados), id],
						)
					).rows[0];
				return (
					await client.query<Contato>(
						`INSERT INTO contatos(${colunas.join(",")},criado_por) VALUES(${colunas.map((_, posicao) => `$${posicao + 1}`).join(",")},$${colunas.length + 1}) RETURNING *`,
						[...Object.values(dados), usuario.id],
					)
				).rows[0];
			},
		);
		if (!resultado)
			return res.status(404).json({ sucesso: false, mensagem: "Contato não encontrado." });
		if (!("id" in resultado))
			return res.status(resultado.status).json({ sucesso: false, mensagem: resultado.mensagem });
		res.status(id ? 200 : 201).json({
			sucesso: true,
			dados: gerenciaAcesso(usuario, resultado.criado_por) ? resultado : semRestritos(resultado),
		});
	} catch (erro) {
		const { code, constraint } = comoErro(erro);
		if (code === "23505" && constraint?.startsWith("contatos_duplicado_"))
			return res.status(409).json({
				sucesso: false,
				mensagem: `Já existe um contato com este ${constraint.replace("contatos_duplicado_", "")}. Revise o contato existente com a gestão.`,
			});
		next(erro);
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
	} catch (erro) {
		next(erro);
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
			const imovel = (
				await client.query<{ criado_por: string; codigo_referencia: string | null }>(
					"SELECT criado_por,codigo_referencia FROM imoveis WHERE id=$1",
					[imovel_id],
				)
			).rows[0];
			if (!imovel || (!gestao(usuario) && imovel.criado_por !== usuario.id)) return false;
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
					`${req.body.remover === true ? "Remoção" : "Inclusão"} de vínculo ${papel} · imóvel ${imovel.codigo_referencia}`,
					usuario.id,
				],
			);
			return true;
		});
		res.status(ok ? 200 : 404).json({
			sucesso: ok,
			mensagem: ok ? "Vínculo atualizado." : "Contato ou imóvel sem acesso.",
		});
	} catch (erro) {
		next(erro);
	}
}

/**
 * GET /contatos-acessos: usuários ativos do painel que podem ver contatos, para o controle de acesso.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 */
async function usuariosAcesso(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const { rows } = await pool.query<{ id: string; nome: string; perfil: string }>(
			"SELECT id,nome,perfil FROM usuarios WHERE ativo=true AND perfil IN ('administrador','gerente','corretor') ORDER BY nome,id",
		);
		res.json({
			sucesso: true,
			dados: rows.map((listado) => ({ ...listado, atual: listado.id === usuario.id })),
		});
	} catch (erro) {
		next(erro);
	}
}

/**
 * POST /contatos/:id/relacoes: inclui ou remove um vínculo pessoal ou empresarial entre dois
 * contatos. O vínculo é único para o par e o tipo, aparece nas duas fichas e entra no histórico
 * de ambos.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function relacao(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const id = parametro(req, "id");
		const corpo = contactRelationInput.safeParse(req.body);
		if (!corpo.success || corpo.data.contato_id === id)
			return res.status(400).json({ sucesso: false, mensagem: "Vínculo inválido." });
		const { contato_id, tipo, remover } = corpo.data;
		const ok = await transacao(async (client) => {
			if (
				!(await acessivel(client, usuario, id)) ||
				!(await acessivel(client, usuario, contato_id))
			)
				return false;
			if (remover)
				await client.query(
					"DELETE FROM contato_relacoes WHERE ((origem=$1 AND destino=$2) OR (origem=$2 AND destino=$1)) AND tipo=$3",
					[id, contato_id, tipo],
				);
			else
				await client.query(
					"INSERT INTO contato_relacoes(origem,destino,tipo) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
					[id, contato_id, tipo],
				);
			for (const contato of [id, contato_id])
				await client.query(
					"INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)",
					[contato, `${remover ? "Remoção" : "Inclusão"} de vínculo pessoal: ${tipo}`, usuario.id],
				);
			return true;
		});
		res.status(ok ? 200 : 404).json({
			sucesso: ok,
			mensagem: ok ? "Vínculo atualizado." : "Contato não encontrado.",
		});
	} catch (erro) {
		const { code, constraint } = comoErro(erro);
		if (code === "23505" && constraint === "contato_conjuges_pkey")
			return res
				.status(409)
				.json({ sucesso: false, mensagem: "Uma das pessoas já possui cônjuge vinculado." });
		next(erro);
	}
}

/**
 * GET /contatos/:id/conjuges: o cônjuge do contato ou, se não houver, as pessoas físicas
 * acessíveis que ainda não têm cônjuge. Um cônjuge que o usuário não acessa não é revelado.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro segue para `next`.
 */
async function conjuges(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	try {
		const contato = await acessivel(pool, usuario, parametro(req, "id"));
		if (!contato)
			return res.status(404).json({ sucesso: false, mensagem: "Contato não encontrado." });
		const parceiro = (
			await pool.query<{ parceiro_id: string }>(
				"SELECT parceiro_id FROM contato_conjuges WHERE contato_id=$1",
				[contato.id],
			)
		).rows[0];
		const visivel = parceiro ? await acessivel(pool, usuario, parceiro.parceiro_id) : undefined;
		const opcoes =
			parceiro ?
				[]
			:	(
					await pool.query<{ id: string; nome: string }>(
						`SELECT c.id,c.nome FROM contatos c WHERE c.id<>$1 AND c.tipo_pessoa='fisica' AND NOT EXISTS(SELECT 1 FROM contato_conjuges cj WHERE cj.contato_id=c.id) AND ${filtro(usuario, "c", "$2")} ORDER BY lower(c.nome),c.id`,
						[contato.id, ...parametrosFiltro(usuario)],
					)
				).rows;
		res.json({
			sucesso: true,
			dados: {
				conjuge_id: visivel?.id ?? null,
				possui_conjuge: parceiro !== undefined,
				sem_acesso: parceiro !== undefined && !visivel,
				opcoes,
			},
		});
	} catch (erro) {
		next(erro);
	}
}
export { listar, detalhe, salvar, historico, vincular, relacao, usuariosAcesso, conjuges };
