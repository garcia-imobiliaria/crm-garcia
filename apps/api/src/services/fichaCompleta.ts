const acesso = require("./acessoImoveis");
const { qualidade, documentosAplicaveis } = require("./qualidadeImovel");
async function completar(client, i, usuario, fotos, caracteristicas) {
	const d = i.dados_complementares || {};
	const responsaveis = await client.query("SELECT id,nome FROM usuarios WHERE id=ANY($1::uuid[])", [
		[d.captador_id, d.corretor_id].filter(Boolean),
	]);
	i.responsaveis = {
		captador: responsaveis.rows.find((u) => u.id === d.captador_id)?.nome || null,
		corretor: responsaveis.rows.find((u) => u.id === d.corretor_id)?.nome || null,
	};
	const privado =
		acesso.gestao(usuario) || (usuario.perfil === "corretor" && usuario.id === i.criado_por);
	const idsContatos = [d.captador_contato_id, ...(d.corretores || [])].filter(Boolean);
	const contatosResponsaveis = privado
		? (await client.query("SELECT id,nome FROM contatos WHERE id=ANY($1::uuid[])", [idsContatos]))
				.rows
		: [];
	if (privado) {
		i.responsaveis.captador =
			contatosResponsaveis.find((c) => c.id === d.captador_contato_id)?.nome ||
			i.responsaveis.captador;
		i.responsaveis.corretor =
			(d.corretores || [])
				.map((id) => contatosResponsaveis.find((c) => c.id === id)?.nome)
				.filter(Boolean)
				.join(", ") || i.responsaveis.corretor;
	}
	i.fechamentos = privado
		? (
				await client.query(
					"SELECT id,data_evento,comissao,dados->>'finalidade' AS modalidade, dados->>'valor_venda' AS valor_venda,dados->>'valor_aluguel' AS valor_aluguel FROM arquivo_eventos WHERE imovel_id=$1 AND origem='imobiliaria' ORDER BY data_evento DESC,criado_em DESC",
					[i.id],
				)
			).rows
		: [];
	if (privado && d.proprietario_id && !i.proprietarios.some((p) => p.id === d.proprietario_id)) {
		const p = await client.query("SELECT id,nome FROM contatos WHERE id=$1", [d.proprietario_id]);
		i.proprietarios.push(...p.rows);
	}
	const vinculo = await client.query(
		"SELECT EXISTS(SELECT 1 FROM imovel_proprietarios WHERE imovel_id=$1) AS tem",
		[i.id],
	);
	i.qualidade = qualidade({
		...i,
		proprietarios: vinculo.rows[0].tem ? [{}] : i.proprietarios,
		fotos,
		caracteristicas,
	});
	const docs = (
		await client.query(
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
	const efetivo = await client.query(
		"SELECT dados->>'valor_venda' AS valor FROM arquivo_eventos WHERE imovel_id=$1 AND dados->>'status'='vendido' AND (dados->>'valor_venda')::numeric>0 ORDER BY data_evento DESC,criado_em DESC LIMIT 1",
		[i.id],
	);
	i.valor_referencia_venda = efetivo.rows[0]?.valor || null;
	const area =
		"(CASE WHEN lower(i.tipo_imovel) ~ 'terreno|lote' THEN COALESCE(NULLIF((i.dados_complementares->>'area_terreno')::numeric,0),NULLIF(i.area_total,0),NULLIF(i.area_util,0)) ELSE COALESCE(NULLIF(i.area_util,0),NULLIF((i.dados_complementares->>'area_construida')::numeric,0),NULLIF(i.area_total,0)) END)";
	const valores = [i.id, i.tipo_imovel, i.cidade];
	let where =
		"WHERE i.id<>$1 AND lower(i.tipo_imovel)=lower($2) AND lower(i.cidade)=lower($3) AND i.status='disponivel' AND i.ativo IS DISTINCT FROM FALSE AND " +
		area +
		">0";
	where = acesso.filtrarConsulta(where, valores, usuario);
	const bairroIndex = valores.push(i.bairro || "");
	i.comparacoes = {};
	const precoVenda =
		"COALESCE((SELECT (ae.dados->>'valor_venda')::numeric FROM arquivo_eventos ae WHERE ae.imovel_id=i.id AND ae.dados->>'status'='vendido' AND (ae.dados->>'valor_venda')::numeric>0 ORDER BY ae.data_evento DESC,ae.criado_em DESC LIMIT 1),i.valor_venda)";
	for (const modalidade of ["venda", "aluguel"]) {
		const preco = modalidade === "venda" ? precoVenda : "i.valor_aluguel";
		const r = await client.query(
			`SELECT count(*)::int AS amostra_cidade, avg(${preco}/${area}) AS cidade, count(*) FILTER(WHERE lower(i.bairro)=lower($${bairroIndex}))::int AS amostra_bairro, avg(${preco}/${area}) FILTER(WHERE lower(i.bairro)=lower($${bairroIndex})) AS bairro FROM imoveis i ${where} AND ${preco}>0 AND '${modalidade}'=ANY(string_to_array(i.finalidade,'_'))`,
			valores,
		);
		i.comparacoes[modalidade] = r.rows[0];
	}
}
module.exports = { completar };
