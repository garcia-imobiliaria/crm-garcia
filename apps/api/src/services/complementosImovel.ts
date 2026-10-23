import { inspectionFurnitureSchema } from "@crm/shared";
import type { DadosComplementares, Executor, Imovel } from "../tipos";
import * as contatosVinculados from "./contatosVinculados";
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
 * @param d - Valor recebido em `dados_complementares`.
 *
 * @returns Mensagens de erro; vazia quando tudo é válido.
 */
function validarComplementos(d: unknown): string[] {
	const erros: string[] = [];
	if (!d || typeof d !== "object" || Array.isArray(d)) return ["Dados complementares inválidos."];
	for (const [k, v] of Object.entries(d)) {
		if (k === "vistoria_mobilia") {
			if (!inspectionFurnitureSchema.safeParse(v).success)
				erros.push("Mobília por ambiente inválida.");
		} else if (contatosVinculados.campos.includes(k)) {
			if (!contatosVinculados.validarCampo(k, v))
				erros.push(`${k}: contatos inválidos ou percentuais diferentes de 100%.`);
		} else if (k in ENUMS) {
			if (v !== null && !ENUMS[k]?.includes(v as string)) erros.push(`${k}: opção inválida.`);
		} else if (BOOLEANOS.includes(k)) {
			if (typeof v !== "boolean") erros.push(`${k}: informe sim ou não.`);
		} else if (NUMEROS.includes(k)) {
			if (
				v !== null &&
				(typeof v !== "number" ||
					!Number.isFinite(v) ||
					v < 0 ||
					v > (["lavabos", "quintais"].includes(k) ? 50 : 999999999) ||
					(!["area_construida", "taxas_extras"].includes(k) && !Number.isInteger(v)))
			)
				erros.push(`${k}: número inválido.`);
		} else if (k in TEXTOS) {
			if (v !== null && (typeof v !== "string" || v.length > (TEXTOS[k] ?? Infinity)))
				erros.push(`${k}: texto inválido.`);
		} else if (IDS.includes(k)) {
			if (
				v !== null &&
				(typeof v !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v))
			)
				erros.push(`${k}: identificação inválida.`);
		} else if (k === "proximidades") {
			if (
				!Array.isArray(v) ||
				v.length > 30 ||
				v.some((x: unknown) => typeof x !== "string" || !x.trim() || x.length > 100)
			)
				erros.push("Proximidades inválidas.");
		} else erros.push(`Campo complementar não permitido: ${k}.`);
	}
	return erros;
}

/**
 * Confere se os responsáveis (usuários) informados existem e estão ativos.
 *
 * @param client - Conexão ou transação.
 * @param d - Dados complementares enviados.
 *
 * @returns Mensagens de erro; vazia quando todos existem.
 */
async function validarVinculos(
	client: Executor,
	d: Partial<DadosComplementares> | null | undefined,
): Promise<string[]> {
	const erros: string[] = [];
	for (const c of IDS) {
		if (!d?.[c]) continue;
		const r = await client.query(
			"SELECT id FROM usuarios WHERE id=$1 AND ativo=TRUE AND perfil IN ('administrador','gerente','corretor')",
			[d[c]],
		);
		if (!r.rows.length) erros.push(`${c}: cadastro não encontrado ou inativo.`);
	}
	return erros;
}
type Endereco = Partial<Pick<Imovel, "logradouro" | "bairro" | "cidade" | "estado" | "cep">>;

/**
 * Lista os campos de endereço ausentes (no Arquivo, só bairro, cidade e UF).
 *
 * @param d - Campos de endereço do imóvel.
 * @param arquivo - Verdadeiro para um registro do Arquivo.
 *
 * @returns Uma mensagem por campo ausente.
 */
function enderecoObrigatorio(d: Endereco, arquivo = false): string[] {
	return (
		arquivo ? ["bairro", "cidade", "estado"] : ["logradouro", "bairro", "cidade", "estado", "cep"]
	)
		.filter((c) => !d[c as keyof Endereco]?.trim())
		.map((c) => `Informe ${c}.`);
}

/**
 * Gera a metadescrição (até 160 caracteres) a partir da descrição ou do título, sem HTML.
 *
 * @param d - Descrição e título do imóvel.
 *
 * @returns O texto da metadescrição.
 */
function metaDescricao(d: Partial<Pick<Imovel, "descricao" | "titulo">>): string {
	return String(d.descricao || d.titulo || "")
		.replace(/<[^>]*>/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 160);
}
export { validarComplementos, validarVinculos, enderecoObrigatorio, metaDescricao, PRIVADOS };
