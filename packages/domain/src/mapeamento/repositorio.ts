import pool from "../comum/pool";
import transacao from "../comum/transacao";

import { areaAbrangePin } from "./contorno";

import type { FichaArea } from "@crm/shared";

import type { Usuario } from "../comum/tipos";

export async function opcoes(usuario: Usuario, id: string) {
	const area = (
		await pool.query(
			"SELECT pontos FROM areas_mapeadas WHERE id=$1 AND (criador_id=$2::uuid OR $4 OR CASE WHEN ficha ? 'acessos' THEN (ficha->'acessos') ? $2::text ELSE compartilhada OR $3 END)",
			[
				id,
				usuario.id,
				["administrador", "gerente"].includes(usuario.perfil),
				usuario.perfil === "administrador",
			],
		)
	).rows[0];
	if (!area) return [];
	const itens = (
		await pool.query(
			"SELECT i.id,concat_ws(' · ',nullif(i.titulo,''),i.logradouro,i.numero,i.complemento) nome,i.longitude,i.latitude,(SELECT f.url FROM imovel_fotos f WHERE f.imovel_id=i.id ORDER BY f.is_capa DESC,f.ordem,f.id LIMIT 1) foto, v.imovel_id IS NOT NULL vinculado FROM imoveis i LEFT JOIN areas_imoveis v ON v.imovel_id=i.id AND v.area_id=$1 WHERE $2 OR i.criado_por=$3 OR i.visivel_corretores ORDER BY nome",
			[id, usuario.perfil !== "corretor", usuario.id],
		)
	).rows;
	return itens.map((i) => ({
		id: i.id,
		nome: i.nome,
		foto: i.foto,
		vinculado: i.vinculado,
		sugerido:
			i.latitude != null &&
			i.longitude != null &&
			areaAbrangePin(area.pontos, [Number(i.longitude), Number(i.latitude)]),
	}));
}
export async function vincular(usuario: Usuario, id: string, imovel: string, incluir: boolean) {
	return transacao(async (cliente) => {
		const permitido = await cliente.query(
			"SELECT a.id FROM areas_mapeadas a JOIN imoveis i ON i.id=$2 WHERE a.id=$1 AND (a.criador_id=$3 OR $4) AND ($5 OR i.criado_por=$3 OR i.visivel_corretores) FOR UPDATE OF a",
			[id, imovel, usuario.id, usuario.perfil === "administrador", usuario.perfil !== "corretor"],
		);
		if (!permitido.rowCount) return false;
		if (incluir)
			await cliente.query(
				"INSERT INTO areas_imoveis(area_id,imovel_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
				[id, imovel],
			);
		else
			await cliente.query("DELETE FROM areas_imoveis WHERE area_id=$1 AND imovel_id=$2", [
				id,
				imovel,
			]);
		return true;
	});
}
const campos = "id,criador_id,ficha,nome,pasta,cor,opacidade,pontos,compartilhada,versao";
export async function areas(usuario: Usuario) {
	return (
		await pool.query(
			"SELECT " +
				campos +
				", (criador_id=$1 OR $2) AS editavel FROM areas_mapeadas WHERE criador_id=$1::uuid OR $2 OR CASE WHEN ficha ? 'acessos' THEN (ficha->'acessos') ? $1::text ELSE compartilhada OR $3 END ORDER BY nome,id",
			[
				usuario.id,
				usuario.perfil === "administrador",
				["administrador", "gerente"].includes(usuario.perfil),
			],
		)
	).rows;
}
export async function historico(usuario: Usuario, id: string) {
	return (
		await pool.query(
			"SELECT r.versao,r.data,r.dados FROM revisoes_mapeamento r JOIN areas_mapeadas a ON a.id=r.area_id WHERE a.id=$1 AND (a.criador_id=$2 OR $3 OR ($4 AND NOT (a.ficha ? 'acessos'))) ORDER BY r.versao DESC",
			[id, usuario.id, usuario.perfil === "administrador", usuario.perfil === "gerente"],
		)
	).rows;
}
export async function salvar(usuario: Usuario, dados: Omit<FichaArea, "editavel">) {
	return transacao(async (cliente) => {
		let acessos = dados.ficha?.acessos;
		if (acessos === undefined) {
			if (!dados.versao) {
				acessos = await padrao(usuario.id, cliente);
			} else {
				const antiga = await cliente.query(
					"SELECT ficha FROM areas_mapeadas WHERE id=$1 AND (criador_id=$2 OR $3)",
					[dados.id, usuario.id, usuario.perfil === "administrador"],
				);
				acessos = antiga.rows[0]?.ficha?.acessos;
			}
		}
		if (acessos) {
			const validos = await cliente.query(
				"SELECT id FROM usuarios WHERE ativo AND perfil IN ('gerente','corretor') AND id=ANY($1::uuid[]) ORDER BY id",
				[acessos],
			);
			dados = { ...dados, ficha: { ...dados.ficha, acessos: validos.rows.map((x) => x.id) } };
		}
		const valores = [
			dados.id,
			usuario.id,
			dados.nome,
			dados.pasta,
			dados.cor,
			dados.opacidade,
			JSON.stringify(dados.pontos),
			dados.compartilhada,
			JSON.stringify(dados.ficha ?? {}),
		];
		const resultado =
			dados.versao === 0 ?
				await cliente.query(
					"INSERT INTO areas_mapeadas(id,criador_id,nome,pasta,cor,opacidade,pontos,compartilhada,ficha) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::jsonb) ON CONFLICT DO NOTHING RETURNING versao",
					valores,
				)
			:	await cliente.query(
					"UPDATE areas_mapeadas SET nome=$3,pasta=$4,cor=$5,opacidade=$6,pontos=$7::jsonb,compartilhada=$8,ficha=$9::jsonb,versao=versao+1 WHERE id=$1 AND (criador_id=$2 OR $10) AND versao=$11 AND (nome,pasta,cor,opacidade,pontos,compartilhada,ficha) IS DISTINCT FROM ($3,$4,$5,$6,$7::jsonb,$8,$9::jsonb) RETURNING versao",
					[...valores, usuario.perfil === "administrador", dados.versao],
				);
		if (!resultado.rowCount) {
			const atual = await cliente.query(
				"SELECT versao FROM areas_mapeadas WHERE id=$1 AND (criador_id=$2 OR $3) AND versao=$4",
				[dados.id, usuario.id, usuario.perfil === "administrador", dados.versao],
			);
			return atual.rows[0]?.versao as number | undefined;
		}
		const versao = Number(resultado.rows[0].versao);
		await cliente.query(
			"INSERT INTO revisoes_mapeamento(area_id,versao,dados,autor_id) VALUES ($1,$2,$3,$4)",
			[dados.id, versao, JSON.stringify({ ...dados, versao }), usuario.id],
		);
		return versao;
	});
}

export async function listarPins(usuario: Usuario) {
	return (
		await pool.query(
			"SELECT id,nome,ponto,centro,(criador_id=$1 OR $3) editavel FROM pins_mapa WHERE centro OR criador_id=$1 OR $2 ORDER BY centro DESC,nome,id",
			[usuario.id, usuario.perfil !== "corretor", usuario.perfil === "administrador"],
		)
	).rows;
}
export async function criarPin(usuario: Usuario, nome: string, ponto: [number, number]) {
	await pool.query("INSERT INTO pins_mapa(criador_id,nome,ponto) VALUES ($1,$2,$3::jsonb)", [
		usuario.id,
		nome,
		JSON.stringify(ponto),
	]);
}

// Mantém a contagem e o limite em uma única operação mesmo com várias instâncias da API.
const mesAtual = "to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles','YYYY-MM')";
export async function reservarVistaRua() {
	const resultado = await pool.query(
		"INSERT INTO consumo_street_view(mes,eventos) VALUES (" +
			mesAtual +
			",1) ON CONFLICT(mes) DO UPDATE SET eventos=consumo_street_view.eventos+1 WHERE consumo_street_view.eventos<5000 RETURNING mes,eventos",
	);
	return resultado.rows[0];
}
export async function avisosVistaRua() {
	const r = await pool.query(
		"SELECT " +
			mesAtual +
			" AS mes,COALESCE((SELECT eventos FROM consumo_street_view WHERE mes=" +
			mesAtual +
			"),0) AS eventos",
	);
	const { mes, eventos } = r.rows[0];
	return {
		mes,
		eventos,
		avisos: Array.from(
			{ length: Math.max(0, Math.floor((eventos - 4000) / 100) + 1) },
			(_, i) => 4000 + i * 100,
		),
	};
}

async function padrao(
	criador: string,
	executor: Pick<typeof pool, "query"> = pool,
): Promise<string[]> {
	const r = await executor.query(
		"SELECT ficha->'acessos' grupo FROM areas_mapeadas WHERE criador_id=$1 AND ficha ? 'acessos' GROUP BY ficha->'acessos' ORDER BY count(*) DESC,max(id::text) DESC LIMIT 1",
		[criador],
	);
	return r.rows[0]?.grupo ?? [];
}
export async function equipe(usuario: Usuario) {
	return {
		usuario: usuario.id,
		nome: usuario.nome,
		padrao: await padrao(usuario.id),
		usuarios: (
			await pool.query(
				"SELECT id,nome,perfil FROM usuarios WHERE ativo AND perfil IN ('administrador','gerente','corretor') ORDER BY nome",
			)
		).rows,
	};
}
export async function excluirArea(usuario: Usuario, id: string, versao: number) {
	return transacao(async (cliente) => {
		const area = await cliente.query(
			"SELECT id FROM areas_mapeadas WHERE id=$1 AND versao=$2 AND (criador_id=$3 OR $4) FOR UPDATE",
			[id, versao, usuario.id, usuario.perfil === "administrador"],
		);
		if (!area.rowCount) return false;
		for (const tabela of ["areas_imoveis", "revisoes_mapeamento"])
			await cliente.query("DELETE FROM " + tabela + " WHERE area_id=$1", [id]);
		await cliente.query("DELETE FROM areas_mapeadas WHERE id=$1", [id]);
		return true;
	});
}

export async function alterarPin(usuario: Usuario, id: string, nome: string) {
	return (
		(
			await pool.query(
				"UPDATE pins_mapa SET nome=$3 WHERE id=$1 AND (criador_id=$2 OR $4) RETURNING id",
				[id, usuario.id, nome, usuario.perfil === "administrador"],
			)
		).rowCount === 1
	);
}
export async function excluirPin(usuario: Usuario, id: string) {
	return (
		(
			await pool.query("DELETE FROM pins_mapa WHERE id=$1 AND (criador_id=$2 OR $3) RETURNING id", [
				id,
				usuario.id,
				usuario.perfil === "administrador",
			])
		).rowCount === 1
	);
}
