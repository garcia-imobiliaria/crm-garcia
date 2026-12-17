import { ErroDominio } from "../comum/erros";
import { campoDe } from "../comum/registro";

import {
	buscarCaracteristicas,
	salvarCaracteristicas,
	validarCaracteristicas,
} from "./caracteristicas";
import * as complementosImovel from "./complementosImovel";
import * as contatosVinculados from "./contatosVinculados";
import * as repositorio from "./repositorio";
import { validarCoordenadas, validarValoresFinalidade } from "./validacaoImovel";

import type { Conexao } from "../comum/conexao";
import type { DadosImovel, Imovel, Usuario } from "../comum/tipos";

/**
 * Valida alterações parciais contra o imóvel atual e devolve os códigos de características anteriores.
 *
 * @param conexao - Transação em curso.
 * @param atual - Imóvel como está gravado.
 * @param dados - Alterações enviadas, já normalizadas.
 * @param usuario - Usuário que altera.
 *
 * @returns Os erros encontrados e os códigos de características atuais.
 */
async function validar(
	conexao: Conexao,
	atual: Imovel,
	dados: DadosImovel,
	usuario: Usuario,
): Promise<{ erros: string[]; anteriores: string[] }> {
	const { banco } = conexao;
	const erros: string[] = [...(await contatosVinculados.validar(banco, dados, usuario))];
	if (["vendido", "alugado"].includes(dados.status ?? "") && dados.status !== atual.status)
		erros.push(
			"Use Registrar fechamento na ficha do imóvel para confirmar data e valor e gerar o Arquivo.",
		);
	const extras = { ...atual.dados_complementares, ...dados.dados_complementares };
	erros.push(...(await complementosImovel.validarVinculos(banco, dados.dados_complementares)));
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
	const anteriores = (await buscarCaracteristicas(banco, atual.id)).map(
		(caracteristica) => caracteristica.codigo,
	);
	if (
		["caracteristicas", "tipo_imovel", "em_condominio", "dados_complementares"].some(
			(campo) => campo in dados,
		)
	)
		erros.push(
			...(await validarCaracteristicas(
				banco,
				dados.caracteristicas ?? anteriores,
				{ ...atual, ...dados, dados_complementares: extras },
				anteriores,
			)),
		);
	return { erros, anteriores };
}

/**
 * Valida e grava as alterações do imóvel (colunas, características e proprietários) na transação
 * em curso. A edição direta e a aprovação de um pedido de edição passam por aqui.
 *
 * @param conexao - Transação em curso, com o imóvel travado.
 * @param atual - Imóvel como está gravado.
 * @param dados - Alterações enviadas, já normalizadas.
 * @param usuario - Usuário que altera.
 *
 * @returns O imóvel atualizado, com os códigos das características.
 *
 * @throws {ErroDominio} 400 com a lista de problemas quando a alteração não vale.
 */
async function editarNaTransacao(
	conexao: Conexao,
	atual: Imovel,
	dados: DadosImovel,
	usuario: Usuario,
): Promise<Imovel & { caracteristicas: string[] }> {
	const { erros, anteriores } = await validar(conexao, atual, dados, usuario);
	if (erros.length) throw new ErroDominio(erros.join(" "), 400, { erros });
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
	const atualizado = await repositorio.atualizarColunas(conexao.executor, atual.id, alteracoes);
	if (caracteristicas !== undefined)
		await salvarCaracteristicas(conexao.banco, atual.id, caracteristicas);
	await contatosVinculados.salvarProprietarios(conexao.banco, atual.id, proprietarios);
	return { ...atualizado, caracteristicas: caracteristicas ?? anteriores };
}

/**
 * Valor atual de cada campo que a alteração toca, para comparar depois com `mudouDesde`. Dos dados
 * complementares, só as chaves alteradas.
 *
 * @param atual - Imóvel como está gravado.
 * @param dados - Alterações propostas.
 * @param caracteristicas - Códigos das características atuais.
 *
 * @returns Os valores atuais, por campo.
 */
function retratoAntes(atual: Imovel, dados: DadosImovel, caracteristicas: string[]) {
	return Object.fromEntries(
		Object.keys(dados).map((coluna) => [
			coluna,
			coluna === "caracteristicas" ? caracteristicas
			: coluna === "dados_complementares" ?
				Object.fromEntries(
					Object.keys(dados.dados_complementares ?? {}).map((campo) => [
						campo,
						campoDe(atual.dados_complementares, campo) ?? null,
					]),
				)
			:	campoDe(atual, coluna),
		]),
	);
}

/**
 * Compara um valor de base com o atual; listas valem como conjuntos.
 *
 * @param primeiro - Valor guardado no retrato.
 * @param segundo - Valor atual.
 *
 * @returns `true` quando são iguais.
 */
function igual(primeiro: unknown, segundo: unknown) {
	const normal = (valor: unknown): unknown => (Array.isArray(valor) ? valor.toSorted() : valor);
	return JSON.stringify(normal(primeiro)) === JSON.stringify(normal(segundo));
}

/**
 * Diz se algum campo do retrato tirado por `retratoAntes` mudou desde então.
 *
 * @param conexao - Transação em curso, com o imóvel travado.
 * @param atual - Imóvel como está gravado agora.
 * @param retrato - Valores por campo no momento do retrato.
 *
 * @returns `true` quando algum campo difere.
 */
async function mudouDesde(conexao: Conexao, atual: Imovel, retrato: Record<string, unknown>) {
	const caracteristicas = (await buscarCaracteristicas(conexao.banco, atual.id)).map(
		(caracteristica) => caracteristica.codigo,
	);
	return Object.entries(retrato).some(
		([campo, valor]) =>
			!igual(
				valor,
				campo === "caracteristicas" ? caracteristicas
				: campo === "dados_complementares" ?
					Object.fromEntries(
						Object.keys(typeof valor === "object" && valor !== null ? valor : {}).map((chave) => [
							chave,
							campoDe(atual.dados_complementares, chave) ?? null,
						]),
					)
				:	campoDe(atual, campo),
			),
	);
}

export { validar, editarNaTransacao, retratoAntes, mudouDesde };
