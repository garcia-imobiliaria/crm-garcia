const ENUMS = {
	uso: ["residencial", "comercial", "residencial_comercial", "rural"],
	etapa: ["projeto", "construcao", "pronto"],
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
const BOOLEANOS = [
	"alto_padrao",
	"aceita_permuta",
	"esquina",
	"visita_acompanhada",
	"exibir_valor_venda",
	"exibir_valor_aluguel",
	"permite_placa",
	"contrato_exclusividade",
];
const NUMEROS = [
	"salas",
	"cozinhas",
	"varandas",
	"areas_servico",
	"dependencias",
	"area_construida",
	"area_terreno",
	"taxas_extras",
];
const TEXTOS = {
	dimensoes_terreno: 100,
	conjuge_nome: 160,
	horarios_visita: 1000,
	chave_nome: 160,
	chave_telefone: 30,
	observacoes_internas: 10000,
};
const IDS = ["proprietario_id", "captador_id", "corretor_id"];
const PRIVADOS = [
	...IDS,
	...require("./contatosVinculados").campos,
	"conjuge_nome",
	"horarios_visita",
	"chave_local",
	"chave_nome",
	"chave_telefone",
	"observacoes_internas",
];
function validarComplementos(d) {
	const erros = [];
	if (!d || typeof d !== "object" || Array.isArray(d)) return ["Dados complementares inválidos."];
	for (const [k, v] of Object.entries(d)) {
		if (require("./contatosVinculados").campos.includes(k)) {
			if (!require("./contatosVinculados").validarCampo(k, v))
				erros.push(`${k}: contatos inválidos ou percentuais diferentes de 100%.`);
		} else if (k in ENUMS) {
			if (v !== null && !ENUMS[k].includes(v)) erros.push(`${k}: opção inválida.`);
		} else if (BOOLEANOS.includes(k)) {
			if (typeof v !== "boolean") erros.push(`${k}: informe sim ou não.`);
		} else if (NUMEROS.includes(k)) {
			if (
				v !== null &&
				(typeof v !== "number" ||
					!Number.isFinite(v) ||
					v < 0 ||
					v > 999999999 ||
					(!["area_construida", "area_terreno", "taxas_extras"].includes(k) &&
						!Number.isInteger(v)))
			)
				erros.push(`${k}: número inválido.`);
		} else if (k in TEXTOS) {
			if (v !== null && (typeof v !== "string" || v.length > TEXTOS[k]))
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
				v.some((x) => typeof x !== "string" || !x.trim() || x.length > 100)
			)
				erros.push("Proximidades inválidas.");
		} else erros.push(`Campo complementar não permitido: ${k}.`);
	}
	return erros;
}
async function validarVinculos(client, d) {
	const erros = [];
	for (const c of IDS) {
		if (!d?.[c]) continue;
		const tabela = c === "proprietario_id" ? "contatos" : "usuarios";
		const r = await client.query(
			`SELECT id FROM ${tabela} WHERE id=$1${tabela === "usuarios" ? " AND ativo=TRUE AND perfil IN ('administrador','gerente','corretor')" : ""}`,
			[d[c]],
		);
		if (!r.rows.length) erros.push(`${c}: cadastro não encontrado ou inativo.`);
	}
	return erros;
}
function enderecoObrigatorio(d, arquivo = false) {
	return (
		arquivo ? ["bairro", "cidade", "estado"] : ["logradouro", "bairro", "cidade", "estado", "cep"]
	)
		.filter((c) => !d[c]?.trim())
		.map((c) => `Informe ${c}.`);
}
function metaDescricao(d) {
	return String(d.descricao || d.titulo || "")
		.replace(/<[^>]*>/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 160);
}
module.exports = {
	validarComplementos,
	validarVinculos,
	enderecoObrigatorio,
	metaDescricao,
	PRIVADOS,
};
