import type { ParametrosBusca } from "@/lib/tipos";

export const FAIXAS: [campo: string, rotulo: string][] = [
	["valor_venda", "Venda (R$)"],
	["valor_aluguel", "Aluguel (R$)"],
	["valor_temporada", "Diária (R$)"],
	["area_util", "Área útil (m²)"],
	["area_total", "Área total (m²)"],
];
export const MINIMOS: [campo: string, rotulo: string][] = [
	["quartos", "Quartos"],
	["suites", "Suítes"],
	["banheiros", "Banheiros"],
	["vagas_garagem", "Vagas"],
];
export const BOOLEANOS: [campo: string, rotulo: string][] = [
	["mobiliado", "Mobiliado"],
	["aceita_pet", "Aceita pet"],
	["em_condominio", "Em condomínio"],
];
export const ROTULOS: Record<string, string> = {
	busca: "Busca",
	cidade: "Cidade",
	bairro: "Bairro",
	estado: "UF",
	tipo_imovel: "Tipo",
	status: "Status",
	finalidade: "Finalidade",
	localizacao: "Localização",
	no_site: "No site",
	...Object.fromEntries(BOOLEANOS),
	...Object.fromEntries(MINIMOS.map(([campo, rotulo]) => [`${campo}_min`, `${rotulo} mín.`])),
	...Object.fromEntries(
		FAIXAS.flatMap(([campo, rotulo]) => [
			[`${campo}_min`, `${rotulo} mín.`],
			[`${campo}_max`, `${rotulo} máx.`],
		]),
	),
};
export const STATUS = {
	disponivel: "Disponíveis",
	reservado: "Reservados",
	alugado: "Alugados",
	vendido: "Vendidos",
	inativo: "Inativos",
	todos: "Todos",
};

/**
 * Known catalog filters from the page's search parameters, trimmed and without empty values.
 *
 * @param parametros - Search parameters of the page.
 *
 * @returns The filters as a query string.
 */
export function parametrosFiltros(parametros: ParametrosBusca) {
	const filtros = new URLSearchParams();
	for (const chave of [...Object.keys(ROTULOS), "caracteristicas", "page"]) {
		const valores = Array.isArray(parametros[chave]) ? parametros[chave] : [parametros[chave]];
		for (const valor of valores)
			if (typeof valor === "string" && valor.trim()) filtros.append(chave, valor.trim());
	}
	return filtros;
}

/**
 * Catalog URL with some filters changed; the page is always reset.
 *
 * @param filtros - Current filters.
 * @param mudar - Filters to replace; null or empty removes one.
 * @param base - Path of the catalog.
 *
 * @returns The new URL.
 */
export function urlFiltros(
	filtros: URLSearchParams | string,
	mudar: Record<string, string | string[] | null> = {},
	base = "/",
) {
	const copia = new URLSearchParams(filtros);
	copia.delete("page");
	for (const [chave, valor] of Object.entries(mudar)) {
		copia.delete(chave);
		for (const item of Array.isArray(valor) ? valor : [valor])
			if (item !== null && item !== "") copia.append(chave, item);
	}
	return `${base}${copia.size ? `?${copia}` : ""}`;
}
