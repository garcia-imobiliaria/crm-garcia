import type { Imovel } from "../tipos";

/** Imóvel com as relações que contam para a nota de qualidade do cadastro. */
type ImovelQualificavel = Partial<Imovel> & {
	caracteristicas?: string[];
	fotos?: unknown[];
	proprietarios?: unknown[];
};

/**
 * Pontua o cadastro (0-100) e lista as pendências por regra.
 *
 * @param i - Imóvel com fotos, características e proprietários.
 *
 * @returns Percentual, fotos mínimas, pendências e pesos por regra.
 */
function qualidade(i: ImovelQualificavel) {
	const d = i.dados_complementares ?? {},
		c = i.caracteristicas ?? [],
		terreno = /terreno|lote/i.test(i.tipo_imovel || ""),
		rural = /rural|chacara|sítio|fazenda/i.test(i.tipo_imovel || "");
	// Suítes já fazem parte de quartos/banheiros; não são somadas novamente.
	const fotosMin =
		terreno ? 2 : (
			Math.max(
				2,
				Number(i.quartos || 0) +
					Number(i.banheiros || 0) +
					Math.max(
						Number(d.salas || 0),
						c.includes("sala_estar") || c.includes("sala_tv") || c.includes("sala_tv_integrada") ?
							1
						:	0,
					) +
					Math.max(
						Number(d.cozinhas || 0),
						c.includes("cozinha") || c.includes("cozinha_integrada") ? 1 : 0,
					) +
					Math.max(
						Number(d.varandas || 0),
						c.includes("varanda") || c.includes("varanda_gourmet") ? 1 : 0,
					) +
					Math.max(
						Number(d.areas_servico || 0),
						c.includes("area_servico") || c.includes("area_servico_isolada") ? 1 : 0,
					) +
					Math.max(Number(d.dependencias || 0), c.includes("dependencia") ? 1 : 0) +
					(Number(i.vagas_garagem) > 0 ? 1 : 0) +
					1,
			)
		);
	const regras: [string, string, number, boolean][] = [
		["titulo", "Título com 10 caracteres", 5, (i.titulo || "").trim().length >= 10],
		["descricao", "Descrição com 200 caracteres", 8, (i.descricao || "").trim().length >= 200],
		[
			"fotos",
			`Pelo menos ${fotosMin} fotos (ambientes, garagem e fachada)`,
			20,
			(i.fotos ?? []).length >= fotosMin,
		],
		[
			"endereco",
			"Endereço completo: logradouro, bairro, cidade, UF e CEP",
			15,
			["logradouro", "bairro", "cidade", "estado", "cep"].every((k) => !!i[k]),
		],
		[
			"comodos",
			terreno ? "Área do terreno" : "Quantidades de cômodos preenchidas",
			12,
			terreno ?
				Number(i.area_terreno || i.area_total) > 0
			:	i.quartos != null && i.banheiros != null && i.vagas_garagem != null,
		],
		[
			"area",
			terreno ? "Área do terreno" : "Área útil",
			8,
			Number(terreno ? i.area_terreno || i.area_total : i.area_util) > 0,
		],
		[
			"valores",
			"Valores das modalidades selecionadas",
			15,
			(i.finalidade || "").split("_").every((f) => Number(i["valor_" + f]) > 0),
		],
		["iptu", "IPTU anual informado (zero se isento)", 4, i.valor_iptu != null],
		["condominio", "Condomínio informado (zero se isento)", 3, i.valor_condominio != null],
		["proprietario", "Proprietário vinculado", 5, !!i.proprietarios?.length],
		["caracteristicas", "Características preenchidas", 5, c.length > 0],
	];
	const aplicaveis = regras.filter(
		([k]) => !(k === "condominio" && i.em_condominio === false) && !(k === "iptu" && rural),
	);
	const total = aplicaveis.reduce((n, r) => n + r[2], 0);
	return {
		percentual: Math.round(
			(aplicaveis.filter((r) => r[3]).reduce((n, r) => n + r[2], 0) / total) * 100,
		),
		fotos_minimas: fotosMin,
		pendencias: aplicaveis
			.filter((r) => !r[3])
			.map(([codigo, nome, peso]) => ({ codigo, nome, peso })),
		pesos: Object.fromEntries(aplicaveis.map((r) => [r[0], r[2]])),
	};
}
const TIPOS_DOC: Record<string, string> = {
	termo_venda: "Termo de Venda",
	termo_locacao: "Termo de Locação",
	overlay: "Overlay",
	ficha_cadastral: "Ficha Cadastral",
	contrato: "Contrato",
	inteiro_teor: "Certidão de Inteiro Teor",
	outros: "Outros",
};

/**
 * Tipos de documento exigidos para a finalidade, o tipo e o status do imóvel.
 *
 * @param i - Finalidade, tipo e status do imóvel.
 *
 * @returns Os códigos dos tipos de documento exigidos.
 */
function documentosAplicaveis(i: Pick<Imovel, "finalidade" | "tipo_imovel" | "status">): string[] {
	const modalidades = (i.finalidade || "").split("_");
	return [
		"ficha_cadastral",
		"inteiro_teor",
		...(modalidades.includes("venda") ? ["termo_venda"] : []),
		...(modalidades.includes("aluguel") ? ["termo_locacao"] : []),
		...(/terreno|lote/i.test(i.tipo_imovel || "") ? ["overlay"] : []),
		...(["vendido", "alugado"].includes(i.status) ? ["contrato"] : []),
	];
}
export { qualidade, TIPOS_DOC, documentosAplicaveis };
