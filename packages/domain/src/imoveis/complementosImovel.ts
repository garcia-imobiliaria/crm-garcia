import { inspectionFurnitureSchema } from "@crm/shared";

import * as contatosVinculados from "./contatosVinculados";
import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";

import type { DadosComplementares, Imovel } from "../comum/tipos";

const ENUMS: Record<string, string[]> = {
	uso: ["residencial", "comercial", "residencial_comercial", "rural"],
	orientacao_solar: [
		"norte",
		"sul",
		"leste",
		"oeste",
		"nordeste",
		"noroeste",
		"sudeste",
		"sudoeste",
	],
	chave_local: ["imobiliaria", "portaria", "proprietario", "caseiro", "vizinho", "outros"],
};
const BOOLEANOS: string[] = [
	"alto_padrao",
	"aceita_permuta",
	"aceita_financiamento",
	"esquina",
	"visita_acompanhada",
	"exibir_valor_venda",
	"exibir_valor_aluguel",
	"permite_placa",
	"contrato_exclusividade",
];
const NUMEROS: string[] = [
	"lavabos",
	"quintais",
	"salas",
	"cozinhas",
	"varandas",
	"terracos",
	"areas_servico",
	"dependencias",
	"area_construida",
	"taxas_extras",
];
const TEXTOS: Record<string, number> = {
	dimensoes_terreno: 100,
	conjuge_nome: 160,
	horarios_visita: 1000,
	chave_nome: 160,
	chave_telefone: 30,
	observacoes_internas: 10000,
};
const IDS: string[] = ["captador_id", "corretor_id"];
const PRIVADOS: string[] = [
	...IDS,
	...contatosVinculados.campos,
	"conjuge_nome",
	"horarios_visita",
	"chave_local",
	"chave_nome",
	"chave_telefone",
	"observacoes_internas",
];

/**
 * Valida `dados_complementares` campo a campo.
 *
 * @param dados - Valor recebido em `dados_complementares`.
 *
 * @returns Mensagens de erro; vazia quando tudo é válido.
 */
function validarComplementos(dados: unknown): string[] {
	const erros: string[] = [];
	if (!dados || typeof dados !== "object" || Array.isArray(dados))
		return ["Dados complementares inválidos."];
	for (const [chave, valor] of Object.entries(dados)) {
		if (chave === "vistoria_mobilia") {
			if (!inspectionFurnitureSchema.safeParse(valor).success)
				erros.push("Mobília por ambiente inválida.");
		} else if (contatosVinculados.campos.includes(chave)) {
			if (!contatosVinculados.validarCampo(chave, valor))
				erros.push(`${chave}: contatos inválidos ou percentuais diferentes de 100%.`);
		} else if (chave in ENUMS) {
			if (valor !== null && !ENUMS[chave]?.includes(valor as string))
				erros.push(`${chave}: opção inválida.`);
		} else if (BOOLEANOS.includes(chave)) {
			if (typeof valor !== "boolean") erros.push(`${chave}: informe sim ou não.`);
		} else if (NUMEROS.includes(chave)) {
			if (
				valor !== null &&
				(typeof valor !== "number" ||
					!Number.isFinite(valor) ||
					valor < 0 ||
					valor > (["lavabos", "quintais"].includes(chave) ? 50 : 999999999) ||
					(!["area_construida", "taxas_extras"].includes(chave) && !Number.isInteger(valor)))
			)
				erros.push(`${chave}: número inválido.`);
		} else if (chave in TEXTOS) {
			if (
				valor !== null &&
				(typeof valor !== "string" || valor.length > (TEXTOS[chave] ?? Infinity))
			)
				erros.push(`${chave}: texto inválido.`);
		} else if (IDS.includes(chave)) {
			if (
				valor !== null &&
				(typeof valor !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(valor))
			)
				erros.push(`${chave}: identificação inválida.`);
		} else if (chave === "proximidades") {
			if (
				!Array.isArray(valor) ||
				valor.length > 30 ||
				valor.some((item: unknown) => typeof item !== "string" || !item.trim() || item.length > 100)
			)
				erros.push("Proximidades inválidas.");
		} else erros.push(`Campo complementar não permitido: ${chave}.`);
	}
	return erros;
}

/**
 * Confere se os responsáveis (usuários) informados existem e estão ativos.
 *
 * @param banco - Conexão ou transação.
 * @param dados - Dados complementares enviados.
 *
 * @returns Mensagens de erro; vazia quando todos existem.
 */
async function validarVinculos(
	banco: Banco,
	dados: Partial<DadosComplementares> | null | undefined,
): Promise<string[]> {
	const informados = IDS.filter((campo) => dados?.[campo]);
	const ativos = await repositorio.responsaveisAtivosEntre(
		banco,
		informados.map((campo) => String(dados?.[campo])),
	);
	return informados
		.filter((campo) => !ativos.includes(String(dados?.[campo])))
		.map((campo) => `${campo}: cadastro não encontrado ou inativo.`);
}
type Endereco = Partial<Pick<Imovel, "logradouro" | "bairro" | "cidade" | "estado" | "cep">>;

/**
 * Lista os campos de endereço ausentes (no Arquivo, só bairro, cidade e UF).
 *
 * @param endereco - Campos de endereço do imóvel.
 * @param arquivo - Verdadeiro para um registro do Arquivo.
 *
 * @returns Uma mensagem por campo ausente.
 */
function enderecoObrigatorio(endereco: Endereco, arquivo = false): string[] {
	return (
		arquivo ?
			["bairro", "cidade", "estado"]
		:	["logradouro", "bairro", "cidade", "estado", "cep"])
		.filter((campo) => !endereco[campo as keyof Endereco]?.trim())
		.map((campo) => `Informe ${campo}.`);
}

/**
 * Gera a metadescrição (até 160 caracteres) a partir da descrição ou do título, sem HTML.
 *
 * @param imovel - Descrição e título do imóvel.
 *
 * @returns O texto da metadescrição.
 */
function metaDescricao(imovel: Partial<Pick<Imovel, "descricao" | "titulo">>): string {
	return String(imovel.descricao || imovel.titulo || "")
		.replaceAll(/<[^>]*>/g, " ")
		.replaceAll(/\s+/g, " ")
		.trim()
		.slice(0, 160);
}
export { validarComplementos, validarVinculos, enderecoObrigatorio, metaDescricao, PRIVADOS };
