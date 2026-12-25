import { PROPERTY_STAGES } from "@crm/shared";

import * as complementosImovel from "./complementosImovel";
import * as contatosVinculados from "./contatosVinculados";

import type { DadosImovel } from "../comum/tipos";

/** Id que o formulário escolhe para o cadastro, para um envio repetido não gravar outro imóvel. */
const FORMATO_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const STATUS = ["disponivel", "reservado", "alugado", "vendido", "inativo"];
const FINALIDADES = [
	"venda",
	"aluguel",
	"venda_aluguel",
	"temporada",
	"venda_temporada",
	"aluguel_temporada",
	"venda_aluguel_temporada",
];
const TEXTOS: Record<string, number> = {
	titulo: 100,
	descricao: 50000,
	tipo_imovel: 50,
	cep: 9,
	logradouro: 200,
	numero: 20,
	complemento: 100,
	bairro: 100,
	cidade: 100,
	estado: 2,
	nome_condominio: 150,
	numero_apartamento: 20,
};
const INTEIROS = ["quartos", "suites", "banheiros", "vagas_garagem", "ano_construcao", "andar"];
const CONTAGENS = ["quartos", "suites", "banheiros", "vagas_garagem"];
const VALORES = [
	"valor_venda",
	"valor_aluguel",
	"valor_temporada",
	"valor_condominio",
	"valor_iptu",
];
const AREAS = ["area_util", "area_total", "area_terreno"];

/** Situação da obra aceita pela constraint `imoveis_situacao_check`. */
const SITUACOES: readonly string[] = PROPERTY_STAGES;
const BOOLEANOS = [
	"mobiliado",
	"aceita_pet",
	"publicado_site",
	"visivel_corretores",
	"destaque",
	"em_condominio",
	"tem_placa",
	"mostrar_valor_site",
	"exclusividade_captacao",
	"exclusividade_venda",
	"publicar_portais",
];
const CAMPOS = [
	...Object.keys(TEXTOS),
	"finalidade",
	"status",
	"situacao",
	...INTEIROS,
	...VALORES,
	...AREAS,
	...BOOLEANOS,
	"latitude",
	"longitude",
	"dados_complementares",
];

/**
 * Valida e normaliza o corpo de criação (completo) ou edição (`parcial`) de um imóvel.
 *
 * @param corpo - Corpo JSON recebido.
 * @param parcial - Verdadeiro para edição (campos opcionais).
 *
 * @returns Os dados normalizados e os erros encontrados.
 */
function validarDadosImovel(
	corpo: unknown,
	parcial = false,
): { dados: DadosImovel; erros: string[] } {
	const erros: string[] = [];
	const dados: Record<string, unknown> = {};
	if (!corpo || typeof corpo !== "object" || Array.isArray(corpo))
		return { dados, erros: ["Informe um objeto JSON."] };
	const body = corpo as Record<string, unknown>;
	const permitidos = [
		...CAMPOS,
		"caracteristicas",
		"proprietarios",
		...(!parcial ? ["id", "fotos"] : []),
	];
	for (const campo of Object.keys(body))
		if (!permitidos.includes(campo)) erros.push(`Campo não permitido: ${campo}.`);
	for (const campo of CAMPOS) {
		if (!(campo in body)) continue;
		let valor: unknown = body[campo];
		if (campo === "dados_complementares") {
			erros.push(...complementosImovel.validarComplementos(valor));
		} else if (campo in TEXTOS) {
			if (valor === null || valor === "") valor = null;
			else if (typeof valor !== "string" || valor.trim().length > (TEXTOS[campo] ?? Infinity)) {
				erros.push(`${campo}: texto inválido (máximo ${TEXTOS[campo] ?? 0} caracteres).`);
				continue;
			} else valor = valor.trim() || null;
			if (campo === "estado" && typeof valor === "string") {
				valor = valor.toUpperCase();
				if (
					![
						"AC",
						"AL",
						"AP",
						"AM",
						"BA",
						"CE",
						"DF",
						"ES",
						"GO",
						"MA",
						"MT",
						"MS",
						"MG",
						"PA",
						"PB",
						"PR",
						"PE",
						"PI",
						"RJ",
						"RN",
						"RS",
						"RO",
						"RR",
						"SC",
						"SP",
						"SE",
						"TO",
					].includes(valor as string)
				)
					erros.push("Estado inválido.");
			}
			if (campo === "cep" && typeof valor === "string" && !/^\d{5}-?\d{3}$/.test(valor))
				erros.push("CEP inválido.");
		} else if (BOOLEANOS.includes(campo)) {
			if (typeof valor !== "boolean" && !(campo === "em_condominio" && valor === null))
				erros.push(`${campo} deve ser verdadeiro ou falso.`);
		} else if (campo === "situacao") {
			if (valor !== null && (typeof valor !== "string" || !SITUACOES.includes(valor)))
				erros.push("situacao inválida.");
		} else if (campo === "finalidade" || campo === "status") {
			if (!(campo === "status" ? STATUS : FINALIDADES).includes(valor as string))
				erros.push(`${campo} inválido.`);
		} else {
			if (valor === "" || valor === null) valor = CONTAGENS.includes(campo) ? 0 : null;
			else {
				if (
					(typeof valor !== "number" && typeof valor !== "string") ||
					(typeof valor === "string" && !/^-?\d+(\.\d+)?$/.test(valor.trim()))
				) {
					erros.push(`${campo} deve ser numérico.`);
					continue;
				}
				const numero = Number(valor);
				valor = numero;
				if (
					Number.isFinite(numero) &&
					[...VALORES, ...AREAS].includes(campo) &&
					Number(numero.toFixed(2)) !== numero
				)
					erros.push(`${campo} deve ter no máximo duas casas decimais.`);
				const max =
					INTEIROS.includes(campo) ? 32767
					: VALORES.includes(campo) ? 999999999999.99
					: AREAS.includes(campo) ? 99999999.99
					: campo === "latitude" ? 90
					: 180;
				const min =
					campo === "latitude" ? -90
					: campo === "longitude" ? -180
					: 0;
				if (
					!Number.isFinite(numero) ||
					numero < min ||
					numero > max ||
					(INTEIROS.includes(campo) && !Number.isInteger(numero))
				)
					erros.push(`${campo} está fora do intervalo permitido.`);
			}
		}
		dados[campo] = valor;
	}
	for (const campo of ["tipo_imovel", "finalidade"]) {
		if ((!parcial || campo in body) && !dados[campo]) erros.push(`${campo} é obrigatório.`);
	}
	if (!parcial && body.id !== undefined) {
		if (typeof body.id === "string" && FORMATO_ID.test(body.id)) dados.id = body.id.toLowerCase();
		else erros.push("Identificador do cadastro inválido.");
	}
	if (!parcial && "fotos" in body) {
		if (
			!Array.isArray(body.fotos) ||
			body.fotos.length > 100 ||
			body.fotos.some((url: unknown) => {
				try {
					const parsed = new URL(url as string);
					return (
						typeof url !== "string" ||
						url.length > 2048 ||
						!["http:", "https:"].includes(parsed.protocol) ||
						!!parsed.username ||
						!!parsed.password
					);
				} catch {
					return true;
				}
			})
		)
			erros.push("Fotos devem ser uma lista de até 100 URLs HTTP/HTTPS válidas.");
		else dados.fotos = body.fotos;
	}
	if ("caracteristicas" in body) {
		if (
			!Array.isArray(body.caracteristicas) ||
			body.caracteristicas.length > 100 ||
			body.caracteristicas.some(
				(codigo: unknown) => typeof codigo !== "string" || !/^[a-z][a-z0-9_]{0,79}$/.test(codigo),
			) ||
			new Set(body.caracteristicas).size !== body.caracteristicas.length
		)
			erros.push("Características devem ser uma lista de até 100 códigos únicos válidos.");
		else dados.caracteristicas = body.caracteristicas;
	}
	if ("proprietarios" in body) {
		if (!contatosVinculados.validarProprietarios(body.proprietarios))
			erros.push(
				"Proprietários inválidos: informe contatos distintos com participações que somem 100%.",
			);
		else dados.proprietarios = body.proprietarios;
	}
	if (parcial && !Object.keys(dados).length) erros.push("Nenhum campo válido para atualizar.");
	if (!parcial) erros.push(...validarCoordenadas(dados));
	return { dados, erros };
}

/**
 * Exige valor maior que zero para cada finalidade escolhida.
 *
 * @param dados - Imóvel com finalidade e valores.
 *
 * @returns Uma mensagem por valor ausente.
 */
function validarValoresFinalidade(dados: DadosImovel): string[] {
	const erros: string[] = [];
	const finalidades = typeof dados.finalidade === "string" ? dados.finalidade.split("_") : [];
	if (finalidades.includes("venda") && !(Number(dados.valor_venda) > 0))
		erros.push("Informe um valor de venda maior que zero.");
	if (finalidades.includes("aluguel") && !(Number(dados.valor_aluguel) > 0))
		erros.push("Informe um valor de aluguel maior que zero.");
	if (finalidades.includes("temporada") && !(Number(dados.valor_temporada) > 0))
		erros.push("Informe uma diária de referência de temporada maior que zero.");
	return erros;
}

/**
 * Exige latitude e longitude juntas, ou nenhuma das duas.
 *
 * @param dados - Imóvel com latitude e longitude.
 *
 * @returns Uma mensagem quando só uma coordenada foi informada.
 */
function validarCoordenadas(dados: DadosImovel): string[] {
	const temLatitude = dados.latitude !== null && dados.latitude !== undefined;
	const temLongitude = dados.longitude !== null && dados.longitude !== undefined;
	return temLatitude !== temLongitude ?
			["Informe latitude e longitude juntas, ou remova ambas."]
		:	[];
}
export {
	CAMPOS,
	STATUS,
	FINALIDADES,
	validarDadosImovel,
	validarValoresFinalidade,
	validarCoordenadas,
};
