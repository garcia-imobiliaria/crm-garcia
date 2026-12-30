// Contagem diária dos acessos do site. Nenhuma linha diz quem acessou.
import { ELEGIVEL } from "../vitrine/repositorio";

import type { Executor } from "../comum/tipos";

/** Quanto somar a cada contagem do dia. */
export interface Acrescimo {
	visualizacoes: number;
	contatos: number;
}

/** Linha com as somas de um imóvel e o primeiro dia contado no site. */
interface Somas {
	visualizacoes: number;
	visualizacoes_recentes: number;
	contatos: number;
	contatos_recentes: number;
	desde: string | null;
}

/**
 * Soma um acesso ao dia, no imóvel e no site, numa instrução só. Sem efeito quando o imóvel
 * informado não está no site.
 *
 * @param executor - Conexão.
 * @param dia - Dia de João Pessoa (`AAAA-MM-DD`).
 * @param acrescimo - Quanto somar.
 * @param imovelId - Imóvel acessado; ausente no contato fora da página de um imóvel.
 */
export async function somar(
	executor: Executor,
	dia: string,
	acrescimo: Acrescimo,
	imovelId?: string,
): Promise<void> {
	await executor.query(
		`WITH publicado AS (SELECT i.id FROM imoveis i WHERE ${ELEGIVEL} AND i.id=$1::uuid),
		do_imovel AS (
			INSERT INTO imovel_acessos_diarios AS atual (imovel_id,dia,visualizacoes,contatos)
			SELECT id,$2::date,$3::int,$4::int FROM publicado
			ON CONFLICT (imovel_id,dia) DO UPDATE SET
				visualizacoes=atual.visualizacoes+EXCLUDED.visualizacoes,
				contatos=atual.contatos+EXCLUDED.contatos
		)
		INSERT INTO site_acessos_diarios AS atual (dia,visualizacoes,contatos)
		SELECT $2::date,$3::int,$4::int WHERE $1::uuid IS NULL OR EXISTS (SELECT 1 FROM publicado)
		ON CONFLICT (dia) DO UPDATE SET
			visualizacoes=atual.visualizacoes+EXCLUDED.visualizacoes,
			contatos=atual.contatos+EXCLUDED.contatos`,
		[imovelId ?? null, dia, acrescimo.visualizacoes, acrescimo.contatos],
	);
}

/**
 * Acessos somados de um imóvel, no total e nos últimos 30 dias (hoje e os 29 anteriores).
 *
 * @param executor - Conexão.
 * @param imovelId - Id do imóvel.
 * @param hoje - Dia de João Pessoa (`AAAA-MM-DD`).
 *
 * @returns As somas e o primeiro dia contado no site, nulo antes do primeiro acesso.
 */
export async function somasDoImovel(executor: Executor, imovelId: string, hoje: string) {
	const { rows } = await executor.query<Somas>(
		`SELECT COALESCE(sum(visualizacoes),0)::int AS visualizacoes,
			COALESCE(sum(visualizacoes) FILTER (WHERE dia > $2::date - 30),0)::int AS visualizacoes_recentes,
			COALESCE(sum(contatos),0)::int AS contatos,
			COALESCE(sum(contatos) FILTER (WHERE dia > $2::date - 30),0)::int AS contatos_recentes,
			(SELECT to_char(min(dia),'YYYY-MM-DD') FROM site_acessos_diarios) AS desde
		FROM imovel_acessos_diarios WHERE imovel_id=$1`,
		[imovelId, hoje],
	);
	return rows[0];
}
