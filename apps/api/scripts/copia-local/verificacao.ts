// Verificação da cópia anonimizada (F-17): junta os identificadores e os nomes completos reais da
// cópia bruta e conta quantos ainda aparecem em qualquer linha da cópia anonimizada. Só conta, para
// o log nunca mostrar um dado.
import { identificadores, nomesCitados, nomesDePessoas, textos } from "./textos";

/** As linhas de uma tabela, como `to_jsonb` as devolve. */
export interface Tabela {
	tabela: string;
	linhas: readonly object[];
}

/** O que é real na cópia bruta. */
export interface Reais {
	/** CPFs, CNPJs e telefones só com dígitos, e e-mails em minúsculas. */
	identificadores: ReadonlySet<string>;

	/** Nomes completos de pessoas, normalizados. */
	nomes: readonly string[];
}

/** Quantos dados reais distintos sobraram. */
export interface Sobreviventes {
	identificadores: number;
	nomes: number;
}

/**
 * Tabelas da própria agência: catálogo, configurações, consumo e contagens do site. Ficam iguais e não são pessoas.
 */
export const TABELAS_DA_AGENCIA: ReadonlySet<string> = new Set([
	"caracteristicas",
	"contrato_configuracao",
	"imoveis_proprios_config",
	"consumo_street_view",
	"imovel_acessos_diarios",
	"site_acessos_diarios",
]);

/**
 * Um campo de um objeto JSON.
 *
 * @param valor - Objeto (ou outro valor).
 * @param nome - Nome do campo.
 *
 * @returns O valor do campo, ou `undefined`.
 */
function campo(valor: unknown, nome: string): unknown {
	return typeof valor === "object" && valor !== null ?
			Object.getOwnPropertyDescriptor(valor, nome)?.value
		:	undefined;
}

/** Onde cada tabela guarda nomes de pessoas; noutras colunas `nome` é de outra coisa (área, característica). */
const FONTES_DE_NOMES: Readonly<Record<string, (linha: object) => unknown>> = {
	contatos: (linha) => linha,
	usuarios: (linha) => ({ nome: campo(linha, "nome") }),
	contratos: (linha) => campo(linha, "dados"),
	contrato_versoes: (linha) => campo(linha, "dados"),
	cadastro_envios: (linha) => campo(linha, "dados"),
	areas_mapeadas: (linha) => campo(linha, "ficha"),
	revisoes_mapeamento: (linha) => campo(campo(linha, "dados"), "ficha"),
	imoveis: (linha) => campo(linha, "dados_complementares"),
};

/**
 * Nomes completos de pessoas numa linha.
 *
 * @param tabela - Nome da tabela.
 * @param linha - A linha.
 *
 * @returns Os nomes, normalizados.
 */
export function nomesDaLinha(tabela: string, linha: object): string[] {
	const fonte = FONTES_DE_NOMES[tabela];
	return fonte ? nomesDePessoas(fonte(linha)) : [];
}

/**
 * As tabelas que podem ter dados de pessoas.
 *
 * @param tabelas - Todas as tabelas.
 *
 * @returns Sem as tabelas da agência.
 */
function daCopia(tabelas: readonly Tabela[]): Tabela[] {
	return tabelas.filter(({ tabela }) => !TABELAS_DA_AGENCIA.has(tabela));
}

/**
 * Identificadores e nomes reais da cópia bruta.
 *
 * @param tabelas - Todas as linhas da cópia bruta.
 *
 * @returns O que não pode aparecer na cópia anonimizada.
 */
export function colherReais(tabelas: readonly Tabela[]): Reais {
	const escolhidas = daCopia(tabelas);
	return {
		identificadores: new Set(
			escolhidas.flatMap(({ linhas }) => linhas.flatMap((linha) => identificadores(linha))),
		),
		nomes: [
			...new Set(
				escolhidas.flatMap(({ tabela, linhas }) =>
					linhas.flatMap((linha) => nomesDaLinha(tabela, linha)),
				),
			),
		],
	};
}

/**
 * Conta os dados reais distintos que aparecem na cópia anonimizada, em qualquer texto.
 *
 * @param reais - De `colherReais`, sobre a cópia bruta.
 * @param tabelas - Todas as linhas da cópia anonimizada.
 *
 * @returns As contagens.
 */
export function contarSobreviventes(reais: Reais, tabelas: readonly Tabela[]): Sobreviventes {
	const linhas = daCopia(tabelas).flatMap((tabela) => tabela.linhas);
	const vistos = new Set(linhas.flatMap((linha) => identificadores(linha)));
	const nomes = new Set(
		linhas.flatMap((linha) => textos(linha).flatMap((texto) => nomesCitados(texto, reais.nomes))),
	);
	return {
		identificadores: [...vistos].filter((identificador) => reais.identificadores.has(identificador))
			.length,
		nomes: nomes.size,
	};
}
