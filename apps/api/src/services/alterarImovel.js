const { validarValoresFinalidade, validarCoordenadas } = require("../validacoes/imovel");
const {
	buscarCaracteristicas,
	validarCaracteristicas,
	salvarCaracteristicas,
} = require("./caracteristicas");
async function validar(client, atual, dados, usuario) {
	let erros = [
		...(await require("./contatosVinculados").validar(client, dados.dados_complementares, usuario)),
	];
	if (["vendido", "alugado"].includes(dados.status) && dados.status !== atual.status)
		erros.push(
			"Use Registrar fechamento na ficha do imóvel para confirmar data e valor e gerar o Arquivo.",
		);
	const extras = { ...atual.dados_complementares, ...dados.dados_complementares };
	erros.push(
		...(await require("./complementosImovel").validarVinculos(client, dados.dados_complementares)),
	);
	if (["logradouro", "bairro", "cidade", "estado", "cep"].some((c) => c in dados))
		erros.push(...require("./complementosImovel").enderecoObrigatorio({ ...atual, ...dados }));
	if (dados.destaque === true)
		erros.push("Destaque indisponível: cota do integrador não conectada.");
	if ("latitude" in dados || "longitude" in dados)
		erros.push(...validarCoordenadas({ ...atual, ...dados }));
	if (["finalidade", "valor_venda", "valor_aluguel", "valor_temporada"].some((c) => c in dados))
		erros.push(...validarValoresFinalidade({ ...atual, ...dados }));
	const anteriores = (await buscarCaracteristicas(client, atual.id)).map((c) => c.codigo);
	if (
		["caracteristicas", "tipo_imovel", "em_condominio", "dados_complementares"].some(
			(c) => c in dados,
		)
	)
		erros.push(
			...(await validarCaracteristicas(
				client,
				dados.caracteristicas ?? anteriores,
				{ ...atual, ...dados, dados_complementares: extras },
				anteriores,
			)),
		);
	return { erros, anteriores };
}
async function aplicar(client, atual, dados, usuario) {
	const { erros, anteriores } = await validar(client, atual, dados, usuario);
	if (erros.length) return { status: 400, erros, mensagem: erros.join(" ") };
	const { caracteristicas, ...alteracoes } = dados;
	if (alteracoes.status !== undefined) alteracoes.ativo = alteracoes.status !== "inativo";
	if (dados.dados_complementares)
		alteracoes.dados_complementares = {
			...atual.dados_complementares,
			...dados.dados_complementares,
		};
	if ("titulo" in dados || "descricao" in dados)
		alteracoes.meta_descricao_site = require("./complementosImovel").metaDescricao({
			...atual,
			...dados,
		});
	if (dados.dados_complementares?.proprietarios)
		delete alteracoes.dados_complementares.proprietario_id;
	if (
		dados.dados_complementares &&
		Object.hasOwn(dados.dados_complementares, "captador_contato_id")
	)
		delete alteracoes.dados_complementares.captador_id;
	if (dados.dados_complementares && Object.hasOwn(dados.dados_complementares, "corretores"))
		delete alteracoes.dados_complementares.corretor_id;
	const colunas = Object.keys(alteracoes);
	const { rows } = await client.query(
		`UPDATE imoveis SET ${colunas.length ? colunas.map((c, i) => `${c}=$${i + 1}`).join(",") : "atualizado_em=now()"} WHERE id=$${colunas.length + 1} RETURNING *`,
		[...Object.values(alteracoes), atual.id],
	);
	if (caracteristicas !== undefined) await salvarCaracteristicas(client, atual.id, caracteristicas);
	await require("./contatosVinculados").salvar(client, atual.id, dados.dados_complementares);
	return { dados: { ...rows[0], caracteristicas: caracteristicas ?? anteriores } };
}
module.exports = { validar, aplicar };
