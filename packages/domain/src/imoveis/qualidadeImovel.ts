import { campoDe } from "../comum/registro";

import type { CamposImovel, Imovel } from "../comum/tipos";

/** Imóvel com as relações que contam para a nota de qualidade do cadastro. */
type ImovelQualificavel = Partial<CamposImovel> & {
	caracteristicas?: string[];
	fotos?: unknown[];
	proprietarios?: unknown[];
};

/**
 * Pontua o cadastro (0-100) e lista as pendências por regra.
 *
 * @param imovel - Imóvel com fotos, características e proprietários.
 *
 * @returns Percentual, fotos mínimas, pendências e pesos por regra.
 */
function qualidade(imovel: ImovelQualificavel) {
	const complementos = imovel.dados_complementares ?? {},
		caracteristicas = imovel.caracteristicas ?? [],
		terreno = /terreno|lote/i.test(imovel.tipo_imovel || ""),
		rural = /rural|chacara|sítio|fazenda/i.test(imovel.tipo_imovel || "");
	// Suítes já fazem parte de quartos/banheiros; não são somadas novamente.
	const fotosMin =
		terreno ? 2 : (
			Math.max(
				2,
				Number(imovel.quartos || 0) +
					Number(imovel.banheiros || 0) +
					Math.max(
						Number(complementos.salas || 0),
						(
							caracteristicas.includes("sala_estar") ||
								caracteristicas.includes("sala_tv") ||
								caracteristicas.includes("sala_tv_integrada")
						) ?
							1
						:	0,
					) +
					Math.max(
						Number(complementos.cozinhas || 0),
						caracteristicas.includes("cozinha") || caracteristicas.includes("cozinha_integrada") ?
							1
						:	0,
					) +
					Math.max(
						Number(complementos.varandas || 0),
						caracteristicas.includes("varanda") || caracteristicas.includes("varanda_gourmet") ?
							1
						:	0,
					) +
					Math.max(
						Number(complementos.areas_servico || 0),
						(
							caracteristicas.includes("area_servico") ||
								caracteristicas.includes("area_servico_isolada")
						) ?
							1
						:	0,
					) +
					Math.max(
						Number(complementos.dependencias || 0),
						caracteristicas.includes("dependencia") ? 1 : 0,
					) +
					(Number(imovel.vagas_garagem) > 0 ? 1 : 0) +
					1,
			)
		);
	const regras: [string, string, number, boolean][] = [
		["titulo", "Título com 10 caracteres", 5, (imovel.titulo || "").trim().length >= 10],
		["descricao", "Descrição com 200 caracteres", 8, (imovel.descricao || "").trim().length >= 200],
		[
			"fotos",
			`Pelo menos ${fotosMin} fotos (ambientes, garagem e fachada)`,
			20,
			(imovel.fotos ?? []).length >= fotosMin,
		],
		[
			"endereco",
			"Endereço completo: logradouro, bairro, cidade, UF e CEP",
			15,
			["logradouro", "bairro", "cidade", "estado", "cep"].every(
				(campo) => !!campoDe(imovel, campo),
			),
		],
		[
			"comodos",
			terreno ? "Área do terreno" : "Quantidades de cômodos preenchidas",
			12,
			terreno ?
				Number(imovel.area_terreno || imovel.area_total) > 0
			:	imovel.quartos != null && imovel.banheiros != null && imovel.vagas_garagem != null,
		],
		[
			"area",
			terreno ? "Área do terreno" : "Área útil",
			8,
			Number(terreno ? imovel.area_terreno || imovel.area_total : imovel.area_util) > 0,
		],
		[
			"valores",
			"Valores das modalidades selecionadas",
			15,
			(imovel.finalidade || "")
				.split("_")
				.every((finalidade) => Number(campoDe(imovel, `valor_${finalidade}`)) > 0),
		],
		["iptu", "IPTU anual informado (zero se isento)", 4, imovel.valor_iptu != null],
		["condominio", "Condomínio informado (zero se isento)", 3, imovel.valor_condominio != null],
		["proprietario", "Proprietário vinculado", 5, !!imovel.proprietarios?.length],
		["caracteristicas", "Características preenchidas", 5, caracteristicas.length > 0],
	];
	const aplicaveis = regras.filter(
		([chave]) =>
			!(chave === "condominio" && imovel.em_condominio === false) && !(chave === "iptu" && rural),
	);
	const total = aplicaveis.reduce((soma, regra) => soma + regra[2], 0);
	return {
		percentual: Math.round(
			(aplicaveis.filter((regra) => regra[3]).reduce((soma, regra) => soma + regra[2], 0) / total) *
				100,
		),
		fotos_minimas: fotosMin,
		pendencias: aplicaveis
			.filter((regra) => !regra[3])
			.map(([codigo, nome, peso]) => ({ codigo, nome, peso })),
		pesos: Object.fromEntries(aplicaveis.map((regra) => [regra[0], regra[2]])),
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
 * @param imovel - Finalidade, tipo e status do imóvel.
 *
 * @returns Os códigos dos tipos de documento exigidos.
 */
function documentosAplicaveis(
	imovel: Pick<Imovel, "finalidade" | "tipo_imovel" | "status">,
): string[] {
	const modalidades = (imovel.finalidade || "").split("_");
	return [
		"ficha_cadastral",
		"inteiro_teor",
		...(modalidades.includes("venda") ? ["termo_venda"] : []),
		...(modalidades.includes("aluguel") ? ["termo_locacao"] : []),
		...(/terreno|lote/i.test(imovel.tipo_imovel || "") ? ["overlay"] : []),
		...(["vendido", "alugado"].includes(imovel.status) ? ["contrato"] : []),
	];
}
export { qualidade, TIPOS_DOC, documentosAplicaveis };
