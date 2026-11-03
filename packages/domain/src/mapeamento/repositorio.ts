import pool from "../comum/pool";
import transacao from "../comum/transacao";

import { areaAbrangePin } from "./contorno";

import type { FichaArea } from "@crm/shared";

import type { Usuario } from "../comum/tipos";

export async function opcoes(usuario: Usuario, id: string) {
	const area = (
		await pool.query(
			"SELECT pontos FROM areas_mapeadas WHERE id=$1 AND (criador_id=$2 OR compartilhada OR $3)",
			[id, usuario.id, ["administrador", "gerente"].includes(usuario.perfil)],
		)
	).rows[0];
	if (!area) return [];
	const itens = (
		await pool.query(
			"SELECT i.id,concat_ws(' · ',nullif(i.titulo,''),i.logradouro,i.numero,i.complemento) nome,i.longitude,i.latitude, v.imovel_id IS NOT NULL vinculado FROM imoveis i LEFT JOIN areas_imoveis v ON v.imovel_id=i.id AND v.area_id=$1 WHERE $2 OR i.criado_por=$3 OR i.visivel_corretores ORDER BY nome",
			[id, usuario.perfil !== "corretor", usuario.id],
		)
	).rows;
	return itens.map((i) => ({
		id: i.id,
		nome: i.nome,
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
const campos = "id,ficha,nome,pasta,cor,opacidade,pontos,compartilhada,versao";
export async function areas(usuario: Usuario) {
	return (
		await pool.query(
			"SELECT " +
				campos +
				", (criador_id=$1 OR $2) AS editavel FROM areas_mapeadas WHERE compartilhada OR criador_id=$1 OR $3 ORDER BY nome,id",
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
			"SELECT r.versao,r.data,r.dados FROM revisoes_mapeamento r JOIN areas_mapeadas a ON a.id=r.area_id WHERE a.id=$1 AND (a.criador_id=$2 OR $3) ORDER BY r.versao DESC",
			[id, usuario.id, ["administrador", "gerente"].includes(usuario.perfil)],
		)
	).rows;
}
export async function salvar(usuario: Usuario, dados: Omit<FichaArea, "editavel">) {
	return transacao(async (cliente) => {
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
			"SELECT id,nome,ponto,centro FROM pins_mapa WHERE centro OR criador_id=$1 OR $2 ORDER BY centro DESC,nome",
			[usuario.id, usuario.perfil !== "corretor"],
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
