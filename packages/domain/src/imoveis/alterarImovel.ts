import { unico } from "../comum/unico";

import {
	buscarCaracteristicas,
	salvarCaracteristicas,
	validarCaracteristicas,
} from "./caracteristicas";
import * as complementosImovel from "./complementosImovel";
import * as contatosVinculados from "./contatosVinculados";
import { validarCoordenadas, validarValoresFinalidade } from "./validacaoImovel";

import type { DadosImovel, Executor, Imovel, Usuario } from "../comum/tipos";

/**
 * Valida alterações parciais contra o imóvel atual e devolve os códigos de características anteriores.
 *
 * @param client - Transação em curso.
 * @param atual - Imóvel como está gravado.
 * @param dados - Alterações enviadas, já normalizadas.
 * @param usuario - Usuário que altera.
 *
 * @returns Os erros encontrados e os códigos de características atuais.
 */
async function validar(
	client: Executor,
	atual: Imovel,
	dados: DadosImovel,
	usuario: Usuario,
): Promise<{ erros: string[]; anteriores: string[] }> {
	const erros: string[] = [...(await contatosVinculados.validar(client, dados, usuario))];
	if (["vendido", "alugado"].includes(dados.status ?? "") && dados.status !== atual.status)
		erros.push(
			"Use Registrar fechamento na ficha do imóvel para confirmar data e valor e gerar o Arquivo.",
		);
	const extras = { ...atual.dados_complementares, ...dados.dados_complementares };
	erros.push(...(await complementosImovel.validarVinculos(client, dados.dados_complementares)));
	if (["logradouro", "bairro", "cidade", "estado", "cep"].some((campo) => campo in dados))
		erros.push(...complementosImovel.enderecoObrigatorio({ ...atual, ...dados }));
	if (dados.destaque === true)
		erros.push("Destaque indisponível: cota do integrador não conectada.");
	if ("latitude" in dados || "longitude" in dados)
		erros.push(...validarCoordenadas({ ...atual, ...dados }));
	if (
		["finalidade", "valor_venda", "valor_aluguel", "valor_temporada"].some(
			(campo) => campo in dados,
		)
	)
		erros.push(...validarValoresFinalidade({ ...atual, ...dados }));
	const anteriores = (await buscarCaracteristicas(client, atual.id)).map(
		(caracteristica) => caracteristica.codigo,
	);
	if (
		["caracteristicas", "tipo_imovel", "em_condominio", "dados_complementares"].some(
			(campo) => campo in dados,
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

/** Resultado de `aplicar`: o imóvel atualizado ou o erro de validação. */
type ResultadoAlteracao =
	| { status: 400; erros: string[]; mensagem: string; dados?: undefined }
	| { dados: Imovel & { caracteristicas: string[] }; status?: undefined };

/**
 * Valida e grava as alterações do imóvel (colunas, características e proprietários).
 *
 * @param client - Transação em curso, com o imóvel travado.
 * @param atual - Imóvel como está gravado.
 * @param dados - Alterações enviadas, já normalizadas.
 * @param usuario - Usuário que altera.
 *
 * @returns O imóvel atualizado ou o erro de validação.
 */
async function aplicar(
	client: Executor,
	atual: Imovel,
	dados: DadosImovel,
	usuario: Usuario,
): Promise<ResultadoAlteracao> {
	const { erros, anteriores } = await validar(client, atual, dados, usuario);
	if (erros.length) return { status: 400, erros, mensagem: erros.join(" ") };
	const { caracteristicas, proprietarios, ...alteracoes }: DadosImovel = dados;
	if (alteracoes.status !== undefined) alteracoes.ativo = alteracoes.status !== "inativo";
	const novos = dados.dados_complementares;
	if (novos) {
		const mesclados = { ...atual.dados_complementares, ...novos };
		if (Object.hasOwn(novos, "captador_contato_id")) delete mesclados.captador_id;
		if (Object.hasOwn(novos, "corretores")) delete mesclados.corretor_id;
		alteracoes.dados_complementares = mesclados;
	}
	if ("titulo" in dados || "descricao" in dados)
		alteracoes.meta_descricao_site = complementosImovel.metaDescricao({
			...atual,
			...dados,
		});
	const colunas = Object.keys(alteracoes);
	const { rows } = await client.query<Imovel>(
		`UPDATE imoveis SET ${colunas.length ? colunas.map((coluna, posicao) => `${coluna}=$${posicao + 1}`).join(",") : "atualizado_em=now()"} WHERE id=$${colunas.length + 1} RETURNING *`,
		[...Object.values(alteracoes), atual.id],
	);
	if (caracteristicas !== undefined) await salvarCaracteristicas(client, atual.id, caracteristicas);
	await contatosVinculados.salvarProprietarios(client, atual.id, proprietarios);
	return { dados: { ...unico({ rows }), caracteristicas: caracteristicas ?? anteriores } };
}
export { validar, aplicar };
