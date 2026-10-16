import { unico } from "../db/unico";

import { filtro, parametrosFiltro } from "./acessoContatos";
import * as acesso from "./acessoImoveis";
import { documentosAplicaveis, qualidade } from "./qualidadeImovel";

import type { Executor, Imovel, Usuario } from "../tipos";

interface Nomeado {
	id: string;
	nome: string;
}

/** Imóvel enriquecido com o que a ficha completa exibe; `completar` preenche os campos opcionais. */
export interface FichaImovel extends Imovel {
	proprietarios: Nomeado[];
	responsaveis?: { captador: string | null; corretor: string | null };
	fechamentos?: Record<string, unknown>[];
	qualidade?: ReturnType<typeof qualidade>;
	qualidade_documental?: { percentual: number; aplicaveis: string[] };
	documentos?: { id: string; tipo: string; nome: string; criado_em: Date }[];
	acesso_documentos?: boolean;
	pode_baixar_contrato?: boolean;
	valor_referencia_venda?: string | null;
	comparacoes?: Record<string, Record<string, unknown>>;
}

/**
 * Acrescenta ao imóvel responsáveis, fechamentos, documentos, qualidade e comparações de preço.
 *
 * @param client - Conexão ou transação.
 * @param i - Ficha a completar; alterada no lugar.
 * @param usuario - Usuário que lê a ficha.
 * @param fotos - Galeria do imóvel.
 * @param caracteristicas - Códigos das características do imóvel.
 */
async function completar(
	client: Executor,
	i: FichaImovel,
	usuario: Usuario,
	fotos: unknown[],
	caracteristicas: string[],
): Promise<void> {
	const d = i.dados_complementares ?? {};
	const responsaveis = await client.query<Nomeado>(
		"SELECT id,nome FROM usuarios WHERE id=ANY($1::uuid[])",
		[[d.captador_id, d.corretor_id].filter(Boolean)],
	);
	i.responsaveis = {
		captador: responsaveis.rows.find((u) => u.id === d.captador_id)?.nome || null,
		corretor: responsaveis.rows.find((u) => u.id === d.corretor_id)?.nome || null,
	};
	const privado =
		acesso.gestao(usuario) || (usuario.perfil === "corretor" && usuario.id === i.criado_por);
	const idsContatos = [d.captador_contato_id, ...(d.corretores ?? [])].filter(Boolean);
	const contatosResponsaveis =
		privado ?
			(
				await client.query<Nomeado>(
					`SELECT c.id,c.nome FROM contatos c WHERE c.id=ANY($1::uuid[]) AND ${filtro(usuario, "c", "$2")}`,
					[idsContatos, ...parametrosFiltro(usuario)],
				)
			).rows
		:	[];
	if (privado) {
		i.responsaveis.captador =
			contatosResponsaveis.find((c) => c.id === d.captador_contato_id)?.nome ||
			i.responsaveis.captador;
		i.responsaveis.corretor =
			(d.corretores ?? [])
				.map((id: string) => contatosResponsaveis.find((c) => c.id === id)?.nome)
				.filter(Boolean)
				.join(", ") || i.responsaveis.corretor;
	}
	i.fechamentos =
		privado ?
			(
				await client.query<Record<string, unknown>>(
					"SELECT id,data_evento,comissao,dados->>'finalidade' AS modalidade, dados->>'valor_venda' AS valor_venda,dados->>'valor_aluguel' AS valor_aluguel FROM arquivo_eventos WHERE imovel_id=$1 AND origem='imobiliaria' ORDER BY data_evento DESC,criado_em DESC",
					[i.id],
				)
			).rows
		:	[];
	const vinculo = await client.query<{ tem: boolean }>(
		"SELECT EXISTS(SELECT 1 FROM imovel_proprietarios WHERE imovel_id=$1) AS tem",
		[i.id],
	);
	i.qualidade = qualidade({
		...i,
		proprietarios: unico(vinculo).tem ? [{}] : i.proprietarios,
		fotos,
		caracteristicas,
	});
	const docs = (
		await client.query<NonNullable<FichaImovel["documentos"]>[number]>(
			"SELECT id,tipo,nome,criado_em FROM imovel_documentos WHERE imovel_id=$1 ORDER BY criado_em DESC",
			[i.id],
		)
	).rows;
	const aplicaveis = documentosAplicaveis(i);
	i.qualidade_documental = {
		percentual: Math.round(
			(aplicaveis.filter((t) => docs.some((d) => d.tipo === t)).length / aplicaveis.length) * 100,
		),
		aplicaveis,
	};
	i.documentos = privado ? docs : [];
	i.acesso_documentos = privado;
	i.pode_baixar_contrato = acesso.gestao(usuario);
	const efetivo = await client.query<{ valor: string }>(
		"SELECT dados->>'valor_venda' AS valor FROM arquivo_eventos WHERE imovel_id=$1 AND dados->>'status'='vendido' AND (dados->>'valor_venda')::numeric>0 ORDER BY data_evento DESC,criado_em DESC LIMIT 1",
		[i.id],
	);
	i.valor_referencia_venda = efetivo.rows[0]?.valor || null;
	const area =
		"(CASE WHEN lower(i.tipo_imovel) ~ 'terreno|lote' THEN COALESCE(NULLIF(i.area_terreno,0),NULLIF(i.area_total,0),NULLIF(i.area_util,0)) ELSE COALESCE(NULLIF(i.area_util,0),NULLIF((i.dados_complementares->>'area_construida')::numeric,0),NULLIF(i.area_total,0)) END)";
	const valores: unknown[] = [i.id, i.tipo_imovel, i.cidade];
	let where =
		"WHERE i.id<>$1 AND lower(i.tipo_imovel)=lower($2) AND lower(i.cidade)=lower($3) AND i.status='disponivel' AND i.ativo IS DISTINCT FROM FALSE AND " +
		area +
		">0";
	where = acesso.filtrarConsulta(where, valores, usuario);
	const bairroIndex = valores.push(i.bairro || "");
	const comparacoes: Record<string, Record<string, unknown>> = {};
	i.comparacoes = comparacoes;
	const precoVenda =
		"COALESCE((SELECT (ae.dados->>'valor_venda')::numeric FROM arquivo_eventos ae WHERE ae.imovel_id=i.id AND ae.dados->>'status'='vendido' AND (ae.dados->>'valor_venda')::numeric>0 ORDER BY ae.data_evento DESC,ae.criado_em DESC LIMIT 1),i.valor_venda)";
	for (const modalidade of ["venda", "aluguel"]) {
		const preco = modalidade === "venda" ? precoVenda : "i.valor_aluguel";
		const r = await client.query<Record<string, unknown>>(
			`SELECT count(*)::int AS amostra_cidade, avg(${preco}/${area}) AS cidade, count(*) FILTER(WHERE lower(i.bairro)=lower($${bairroIndex}))::int AS amostra_bairro, avg(${preco}/${area}) FILTER(WHERE lower(i.bairro)=lower($${bairroIndex})) AS bairro FROM imoveis i ${where} AND ${preco}>0 AND '${modalidade}'=ANY(string_to_array(i.finalidade,'_'))`,
			valores,
		);
		comparacoes[modalidade] = unico(r);
	}
}
export { completar };
