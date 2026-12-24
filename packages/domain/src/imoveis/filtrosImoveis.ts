import { colunaSemAcento, semAcento } from "../comum/acentos";
import { ELEGIVEL } from "../vitrine/repositorio";

import { FINALIDADES, STATUS } from "./validacaoImovel";

// Um único predicado para resultados, totais e futuras consultas do mapa.

/** Parâmetros de consulta já lidos da URL (valores simples ou listas). */
type ConsultaImoveis = Record<string, unknown>;

/** Valida os filtros da URL e monta o `WHERE` parametrizado, a paginação e os erros. */
function construirFiltros(query: ConsultaImoveis, localizacaoExata = true, historico = false) {
	const erros: string[] = [],
		valores: unknown[] = [],
		condicoes: string[] = [];
	const adicionar = (sql: string, valor: unknown) => {
		valores.push(valor);
		condicoes.push(sql.replaceAll("?", `$${valores.length}`));
	};
	const texto = (campo: string, max = 200): string => {
		const valor = query[campo];
		if (valor === undefined || valor === "") return "";
		if (typeof valor !== "string" || valor.length > max) {
			erros.push(`Filtro ${campo} inválido.`);
			return "";
		}
		return valor.trim();
	};
	function numero<P extends number | null>(
		campo: string,
		padrao: P,
		max: number,
		inteiro = false,
	): number | P {
		const valor = texto(campo, 30);
		if (!valor) return padrao;
		if (
			!(inteiro ? /^\d+$/ : /^\d+(\.\d{1,2})?$/).test(valor) ||
			!Number.isFinite(Number(valor)) ||
			Number(valor) > max
		) {
			erros.push(
				`Filtro ${campo} deve ser um número entre 0 e ${max}${inteiro ? ", inteiro" : ", com até duas casas decimais"}.`,
			);
			return padrao;
		}
		return Number(valor);
	}
	const page = numero("page", 1, 1000000, true),
		limit = numero("limit", 20, 100, true);
	if (page < 1 || limit < 1) erros.push("Use page >= 1 e limit entre 1 e 100.");
	const status = texto("status") || "disponivel",
		finalidade = texto("finalidade");
	if (!["todos", ...STATUS].includes(status)) erros.push("Status inválido.");
	if (finalidade && !FINALIDADES.includes(finalidade)) erros.push("Finalidade inválida.");
	if (status === "inativo") condicoes.push("(i.status = 'inativo' OR i.ativo = FALSE)");
	else if (status !== "todos") adicionar("i.status = ?", status);
	if (status === "disponivel") condicoes.push("i.ativo IS DISTINCT FROM FALSE");
	// Busca literal: % e _ fornecidos pelo usuário não viram curingas SQL.
	const literal = (valor: string): string => valor.replaceAll(/[\\%_]/g, "\\$&");
	for (const campo of ["cidade", "bairro"]) {
		const valor = texto(campo);
		if (valor)
			adicionar(`${colunaSemAcento(`i.${campo}`)} LIKE ?`, `%${literal(semAcento(valor))}%`);
	}
	const estado = texto("estado", 2);
	if (estado) {
		if (!/^[a-z]{2}$/i.test(estado)) erros.push("UF inválida.");
		adicionar("UPPER(i.estado) = ?", estado.toUpperCase());
	}
	const tipo = texto("tipo_imovel", 50);
	if (tipo) adicionar("LOWER(i.tipo_imovel) = LOWER(?)", tipo);
	if (finalidade)
		adicionar(
			finalidade.includes("_") ? "i.finalidade = ?" : "? = ANY(string_to_array(i.finalidade, '_'))",
			finalidade,
		);
	const modalidades = texto("modalidades");
	if (modalidades) {
		const lista = modalidades.split(",");
		if (modalidades === "nenhuma") condicoes.push("FALSE");
		else if (lista.some((item) => !["venda", "aluguel", "temporada"].includes(item)))
			erros.push("Modalidades inválidas.");
		else adicionar("string_to_array(i.finalidade, '_') && ?::text[]", lista);
	}
	const busca = texto("busca");
	const termos = semAcento(busca)
		.replaceAll(/\bem negociacao\b/g, "reservado")
		.split(/\s+/);
	if (busca)
		for (const termo of termos) {
			const valor =
				(
					{
						locacao: "aluguel",
						negociacao: "reservado",
						disponiveis: "disponivel",
						alugados: "alugado",
						vendidos: "vendido",
						inativos: "inativo",
						reservados: "reservado",
						paraiba: "pb",
					} as Record<string, string>
				)[termo] || termo;
			const endereco =
				localizacaoExata ? ", i.logradouro, i.numero, i.complemento, i.numero_apartamento" : "";
			adicionar(
				`${colunaSemAcento(
					`concat_ws(' ', i.titulo, i.codigo_referencia, i.bairro, i.cidade, i.estado, i.tipo_imovel, i.finalidade, i.status, i.nome_condominio${
						endereco
					})`,
				)} LIKE ?`,
				`%${literal(valor)}%`,
			);
		}
	const limites = ["south", "north", "west", "east"];
	if (limites.some((campo) => query[campo] !== undefined)) {
		if (!localizacaoExata) erros.push("Seu perfil não pode filtrar por localização exata.");
		const [sul = Number.NaN, norte = Number.NaN, oeste = Number.NaN, leste = Number.NaN] =
			limites.map((campo) => {
				const valor = query[campo];
				return typeof valor === "string" && /^-?\d+(\.\d+)?$/.test(valor) ?
						Number(valor)
					:	Number.NaN;
			});
		const coordenadas = [sul, norte, oeste, leste];
		if (
			coordenadas.some(
				(valor, posicao) => !Number.isFinite(valor) || Math.abs(valor) > (posicao < 2 ? 90 : 180),
			) ||
			sul > norte
		)
			erros.push("Limites do mapa inválidos.");
		else {
			adicionar("i.latitude >= ?", sul);
			adicionar("i.latitude <= ?", norte);
			valores.push(oeste, leste);
			condicoes.push(
				`(i.longitude >= $${valores.length - 1}${oeste > leste ? " OR " : " AND "}i.longitude <= $${valores.length})`,
			);
		}
	}
	for (const campo of [
		"valor_venda",
		"valor_aluguel",
		"valor_temporada",
		"area_util",
		"area_total",
	]) {
		const max = campo.startsWith("valor_") ? 999999999999.99 : 99999999.99;
		const minimo = numero(`${campo}_min`, null, max),
			maximo = numero(`${campo}_max`, null, max);
		if (minimo !== null && maximo !== null && minimo > maximo)
			erros.push(`Mínimo de ${campo} não pode superar o máximo.`);
		if (minimo !== null) adicionar(`i.${campo} >= ?`, minimo);
		if (maximo !== null) adicionar(`i.${campo} <= ?`, maximo);
		if (campo.startsWith("valor_") && (minimo !== null || maximo !== null))
			adicionar("? = ANY(string_to_array(i.finalidade, '_'))", campo.slice(6));
	}
	for (const campo of ["quartos", "suites", "banheiros", "vagas_garagem"]) {
		const minimo = numero(`${campo}_min`, null, 32767, true);
		if (minimo !== null) adicionar(`i.${campo} >= ?`, minimo);
	}
	for (const campo of ["mobiliado", "aceita_pet", "em_condominio"]) {
		const valor = texto(campo);
		if (valor && !["true", "false"].includes(valor)) erros.push(`Filtro ${campo} inválido.`);
		else if (valor) adicionar(`i.${campo} = ?`, valor === "true");
	}
	// Os registros do Arquivo são retratos de negócios: não estão no site.
	const noSite = historico ? "" : texto("no_site");
	if (noSite && !["true", "false"].includes(noSite)) erros.push("Filtro no_site inválido.");
	// `IS NOT TRUE` é o complemento exato: inclui as linhas em que a regra dá nulo.
	else if (noSite) condicoes.push(`(${ELEGIVEL}) IS ${noSite === "true" ? "TRUE" : "NOT TRUE"}`);
	const localizacao = texto("localizacao");
	const localizado = "(i.latitude BETWEEN -90 AND 90 AND i.longitude BETWEEN -180 AND 180) IS TRUE";
	if (localizacao && !["com", "sem"].includes(localizacao))
		erros.push("Filtro de localização inválido.");
	if (localizacao === "com") condicoes.push(`(${localizado})`);
	if (localizacao === "sem") condicoes.push(`NOT (${localizado})`);
	let bruto = query.caracteristicas ?? [];
	if (typeof bruto === "string") bruto = bruto ? [bruto] : [];
	let caracteristicas: string[] = [];
	if (
		!Array.isArray(bruto) ||
		bruto.length > 100 ||
		bruto.some(
			(codigo: unknown) => typeof codigo !== "string" || !/^[a-z][a-z0-9_]{0,79}$/.test(codigo),
		)
	)
		erros.push("Características inválidas.");
	else caracteristicas = [...new Set<string>(bruto)];
	// Todas as características selecionadas devem estar presentes (sem duplicar linhas).
	for (const codigo of caracteristicas)
		adicionar(
			historico ?
				"COALESCE(e.dados->'caracteristicas', '[]'::jsonb) @> jsonb_build_array(?::text)"
			:	"EXISTS (SELECT 1 FROM imovel_caracteristicas ic WHERE ic.imovel_id = i.id AND ic.caracteristica_codigo = ?)",
			codigo,
		);
	return {
		where: condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "",
		valores,
		erros,
		page,
		limit,
		caracteristicas,
		localizado,
	};
}
export { construirFiltros };
