import { validarValoresFinalidade, validarCoordenadas } from "../validacoes/imovel";
import type { DadosImovel, Executor, Imovel, Usuario } from "../tipos";
import * as contatosVinculados from "./contatosVinculados";
import * as complementosImovel from "./complementosImovel";
import {
	buscarCaracteristicas,
	validarCaracteristicas,
	salvarCaracteristicas,
} from "./caracteristicas";
import { unico } from "../db/unico";

/** Valida alterações parciais contra o imóvel atual e devolve os códigos de características anteriores. */
async function validar(
	client: Executor,
	atual: Imovel,
	dados: DadosImovel,
	usuario: Usuario,
): Promise<{ erros: string[]; anteriores: string[] }> {
	const erros: string[] = [
		...(await contatosVinculados.validar(client, dados.dados_complementares, usuario)),
	];
	if (["vendido", "alugado"].includes(dados.status!) && dados.status !== atual.status)
		erros.push(
			"Use Registrar fechamento na ficha do imóvel para confirmar data e valor e gerar o Arquivo.",
		);
	const extras = { ...atual.dados_complementares, ...dados.dados_complementares };
	erros.push(...(await complementosImovel.validarVinculos(client, dados.dados_complementares)));
	if (["logradouro", "bairro", "cidade", "estado", "cep"].some((c) => c in dados))
		erros.push(...complementosImovel.enderecoObrigatorio({ ...atual, ...dados }));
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

/** Resultado de `aplicar`: o imóvel atualizado ou o erro de validação. */
type ResultadoAlteracao =
	| { status: 400; erros: string[]; mensagem: string; dados?: undefined }
	| { dados: Imovel & { caracteristicas: string[] }; status?: undefined };

/** Valida e grava as alterações do imóvel (colunas, características e proprietários). */
async function aplicar(
	client: Executor,
	atual: Imovel,
	dados: DadosImovel,
	usuario: Usuario,
): Promise<ResultadoAlteracao> {
	const { erros, anteriores } = await validar(client, atual, dados, usuario);
	if (erros.length) return { status: 400, erros, mensagem: erros.join(" ") };
	const { caracteristicas, ...alteracoes }: DadosImovel = dados;
	if (alteracoes.status !== undefined) alteracoes.ativo = alteracoes.status !== "inativo";
	const novos = dados.dados_complementares;
	if (novos) {
		const mesclados = { ...atual.dados_complementares, ...novos };
		if (novos.proprietarios) delete mesclados.proprietario_id;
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
		`UPDATE imoveis SET ${colunas.length ? colunas.map((c, i) => `${c}=$${i + 1}`).join(",") : "atualizado_em=now()"} WHERE id=$${colunas.length + 1} RETURNING *`,
		[...Object.values(alteracoes), atual.id],
	);
	if (caracteristicas !== undefined) await salvarCaracteristicas(client, atual.id, caracteristicas);
	await contatosVinculados.salvar(client, atual.id, dados.dados_complementares);
	return { dados: { ...unico({ rows }), caracteristicas: caracteristicas ?? anteriores } };
}
export { validar, aplicar };
