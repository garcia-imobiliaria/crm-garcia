import { filtro, parametrosFiltro } from "../acesso/acessoContatos";
import * as acesso from "../acesso/acessoImoveis";
import { unico } from "../comum/unico";

import { documentosAplicaveis, qualidade } from "./qualidadeImovel";

import type { Executor, Imovel, Usuario } from "../comum/tipos";

interface Nomeado {
	id: string;
	nome: string;
}

/** Imóvel enriquecido com o que a ficha completa exibe; `completar` preenche os campos opcionais. */
export interface FichaImovel extends Imovel {
	proprietarios: Nomeado[];
	historico?: { campos: unknown; criado_em: Date }[];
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
 * @param imovel - Ficha a completar; alterada no lugar.
 * @param usuario - Usuário que lê a ficha.
 * @param fotos - Galeria do imóvel.
 * @param caracteristicas - Códigos das características do imóvel.
 */
async function completar(
	client: Executor,
	imovel: FichaImovel,
	usuario: Usuario,
	fotos: unknown[],
	caracteristicas: string[],
): Promise<void> {
	const complementos = imovel.dados_complementares ?? {};
	const responsaveis = await client.query<Nomeado>(
		"SELECT id,nome FROM usuarios WHERE id=ANY($1::uuid[])",
		[[complementos.captador_id, complementos.corretor_id].filter(Boolean)],
	);
	imovel.responsaveis = {
		captador:
			responsaveis.rows.find((responsavel) => responsavel.id === complementos.captador_id)?.nome ||
			null,
		corretor:
			responsaveis.rows.find((responsavel) => responsavel.id === complementos.corretor_id)?.nome ||
			null,
	};
	const privado =
		acesso.gestao(usuario) || (usuario.perfil === "corretor" && usuario.id === imovel.criado_por);
	const idsContatos = [complementos.captador_contato_id, ...(complementos.corretores ?? [])].filter(
		Boolean,
	);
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
		imovel.responsaveis.captador =
			contatosResponsaveis.find((contato) => contato.id === complementos.captador_contato_id)
				?.nome || imovel.responsaveis.captador;
		imovel.responsaveis.corretor =
			(complementos.corretores ?? [])
				.map((id: string) => contatosResponsaveis.find((contato) => contato.id === id)?.nome)
				.filter(Boolean)
				.join(", ") || imovel.responsaveis.corretor;
	}
	imovel.fechamentos =
		privado ?
			(
				await client.query<Record<string, unknown>>(
					"SELECT id,data_evento,comissao,dados->>'finalidade' AS modalidade, dados->>'valor_venda' AS valor_venda,dados->>'valor_aluguel' AS valor_aluguel FROM arquivo_eventos WHERE imovel_id=$1 AND origem='imobiliaria' ORDER BY data_evento DESC,criado_em DESC",
					[imovel.id],
				)
			).rows
		:	[];
	const vinculo = await client.query<{ tem: boolean }>(
		"SELECT EXISTS(SELECT 1 FROM imovel_proprietarios WHERE imovel_id=$1) AS tem",
		[imovel.id],
	);
	imovel.qualidade = qualidade({
		...imovel,
		proprietarios: unico(vinculo).tem ? [{}] : imovel.proprietarios,
		fotos,
		caracteristicas,
	});
	const documentos = (
		await client.query<NonNullable<FichaImovel["documentos"]>[number]>(
			"SELECT id,tipo,nome,criado_em FROM imovel_documentos WHERE imovel_id=$1 ORDER BY criado_em DESC",
			[imovel.id],
		)
	).rows;
	const aplicaveis = documentosAplicaveis(imovel);
	imovel.qualidade_documental = {
		percentual: Math.round(
			(aplicaveis.filter((tipo) => documentos.some((documento) => documento.tipo === tipo)).length /
				aplicaveis.length) *
				100,
		),
		aplicaveis,
	};
	imovel.documentos = privado ? documentos : [];
	imovel.acesso_documentos = privado;
	imovel.pode_baixar_contrato = acesso.gestao(usuario);
	const efetivo = await client.query<{ valor: string }>(
		"SELECT dados->>'valor_venda' AS valor FROM arquivo_eventos WHERE imovel_id=$1 AND dados->>'status'='vendido' AND (dados->>'valor_venda')::numeric>0 ORDER BY data_evento DESC,criado_em DESC LIMIT 1",
		[imovel.id],
	);
	imovel.valor_referencia_venda = efetivo.rows[0]?.valor || null;
	const area =
		"(CASE WHEN lower(i.tipo_imovel) ~ 'terreno|lote' THEN COALESCE(NULLIF(i.area_terreno,0),NULLIF(i.area_total,0),NULLIF(i.area_util,0)) ELSE COALESCE(NULLIF(i.area_util,0),NULLIF((i.dados_complementares->>'area_construida')::numeric,0),NULLIF(i.area_total,0)) END)";
	const valores: unknown[] = [imovel.id, imovel.tipo_imovel, imovel.cidade];
	let where = `WHERE i.id<>$1 AND lower(i.tipo_imovel)=lower($2) AND lower(i.cidade)=lower($3) AND i.status='disponivel' AND i.ativo IS DISTINCT FROM FALSE AND ${
		area
	}>0`;
	where = acesso.filtrarConsulta(where, valores, usuario);
	const bairroIndex = valores.push(imovel.bairro || "");
	const comparacoes: Record<string, Record<string, unknown>> = {};
	imovel.comparacoes = comparacoes;
	const precoVenda =
		"COALESCE((SELECT (ae.dados->>'valor_venda')::numeric FROM arquivo_eventos ae WHERE ae.imovel_id=i.id AND ae.dados->>'status'='vendido' AND (ae.dados->>'valor_venda')::numeric>0 ORDER BY ae.data_evento DESC,ae.criado_em DESC LIMIT 1),i.valor_venda)";
	for (const modalidade of ["venda", "aluguel"]) {
		const preco = modalidade === "venda" ? precoVenda : "i.valor_aluguel";
		const resultado = await client.query<Record<string, unknown>>(
			`SELECT count(*)::int AS amostra_cidade, avg(${preco}/${area}) AS cidade, count(*) FILTER(WHERE lower(i.bairro)=lower($${bairroIndex}))::int AS amostra_bairro, avg(${preco}/${area}) FILTER(WHERE lower(i.bairro)=lower($${bairroIndex})) AS bairro FROM imoveis i ${where} AND ${preco}>0 AND '${modalidade}'=ANY(string_to_array(i.finalidade,'_'))`,
			valores,
		);
		comparacoes[modalidade] = unico(resultado);
	}
}
export { completar };
