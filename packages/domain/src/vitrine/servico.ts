// Vitrine pública: busca e ficha dos imóveis publicados, sem dados privados nem endereço exato
// (a localização sai como região aproximada).
import * as armazenamento from "../armazenamento/servico";
import { semAcento } from "../comum/acentos";
import { conexaoPadrao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";
import { campoDe } from "../comum/registro";
import { regiaoPublica } from "../imoveis/regiaoPublica";

import * as repositorio from "./repositorio";

import type { CriteriosVitrine, ImovelPublico } from "./repositorio";

/** Início da URL de uma foto guardada no painel; na vitrine ela vira `/site/fotos/:id`. */
const PREFIXO_PAINEL = "/api/fotos/";

/** Imóveis por página da vitrine. */
const POR_PAGINA = 12;

/** Campos do imóvel que a vitrine mostra como estão. */
const CAMPOS = [
	"id",
	"codigo_referencia",
	"titulo",
	"descricao",
	"tipo_imovel",
	"finalidade",
	"bairro",
	"cidade",
	"estado",
	"area_util",
	"area_total",
	"quartos",
	"suites",
	"banheiros",
	"vagas_garagem",
	"valor_condominio",
	"valor_iptu",
];

/** Filtros aceitos na URL da vitrine. */
const FILTROS = ["busca", "finalidade", "tipo", "quartos", "max", "page", "regiao"];

/**
 * Reduz o imóvel aos campos que a vitrine pode expor. Preços ocultos saem nulos; fotos locais
 * passam a ser servidas pela vitrine.
 *
 * @param imovel - Linha da vitrine.
 *
 * @returns O imóvel público.
 */
function publico(imovel: ImovelPublico) {
	const saida: Record<string, unknown> = Object.fromEntries(
		CAMPOS.map((campo) => [campo, campoDe(imovel, campo)]),
	);
	saida.regiao = regiaoPublica(imovel);
	for (const finalidade of ["venda", "aluguel", "temporada"])
		saida[`valor_${finalidade}`] =
			(
				imovel.mostrar_valor_site === false ||
				campoDe(imovel.dados_complementares, `exibir_valor_${finalidade}`) === false
			) ?
				null
			:	campoDe(imovel, `valor_${finalidade}`);
	saida.fotos = imovel.fotos
		.map((foto) => ({
			url:
				foto.url?.startsWith(PREFIXO_PAINEL) ? foto.url.replace(PREFIXO_PAINEL, "/site/fotos/")
				: /^https?:\/\//i.test(foto.url ?? "") ? foto.url
				: null,
		}))
		.filter((foto) => foto.url);
	saida.caracteristicas = imovel.caracteristicas.map((caracteristica) => caracteristica.nome);
	return saida;
}

/**
 * Valida os filtros da URL.
 *
 * @param consulta - Parâmetros recebidos.
 *
 * @returns Os critérios da busca e a página.
 */
function criteriosDe(consulta: Record<string, unknown>) {
	const texto: Record<string, string> = {};
	for (const filtro of FILTROS) {
		const valor = consulta[filtro];
		if (valor === undefined || valor === "") continue;
		if (typeof valor !== "string" || valor.length > 150) throw new ErroDominio("Filtro inválido.");
		texto[filtro] = valor;
	}
	const criterios: CriteriosVitrine = {};
	if (texto.busca) criterios.busca = semAcento(texto.busca).replaceAll(/[\\%_]/g, "\\$&");
	if (texto.finalidade) {
		if (texto.finalidade !== "venda" && texto.finalidade !== "aluguel")
			throw new ErroDominio("Modalidade inválida.");
		criterios.finalidade = texto.finalidade;
	}
	if (texto.tipo) criterios.tipo = semAcento(texto.tipo).replaceAll("_", " ");
	if (texto.quartos) {
		if (!/^[1-9]$/.test(texto.quartos)) throw new ErroDominio("Quartos inválidos.");
		criterios.quartos = Number(texto.quartos);
	}
	if (texto.max) {
		if (!/^\d{1,12}$/.test(texto.max) || !criterios.finalidade)
			throw new ErroDominio("Selecione a modalidade e um valor válido.");
		criterios.maximo = Number(texto.max);
	}
	const pagina = Number(texto.page ?? 1);
	if (!Number.isInteger(pagina) || pagina < 1 || pagina > 10000)
		throw new ErroDominio("Página inválida.");
	if (texto.regiao) {
		const celula = /^(-?\d{1,5}):(-?\d{1,5})$/.exec(texto.regiao);
		if (!celula) throw new ErroDominio("Região inválida.");
		criterios.regiao = [Number(celula[1]), Number(celula[2])];
	}
	return { criterios, pagina };
}

/**
 * Busca pública: uma página de imóveis publicados, os tipos para o filtro e as regiões (com
 * quantos imóveis e quais bairros) da busca sem o filtro de região.
 *
 * @param consulta - Filtros da URL.
 *
 * @returns Os imóveis públicos, os tipos, as regiões, o total, a página e o total de páginas.
 */
export async function listar(consulta: Record<string, unknown>) {
	const { criterios, pagina } = criteriosDe(consulta);
	const { executor } = conexaoPadrao();
	const grupos = new Map<
		string,
		NonNullable<ReturnType<typeof regiaoPublica>> & { quantidade: number; bairros: string[] }
	>();
	for (const linha of await repositorio.localizacoes(executor, criterios)) {
		const regiao = regiaoPublica(linha);
		if (!regiao) continue;
		const atual = grupos.get(regiao.codigo) ?? { ...regiao, quantidade: 0, bairros: [] };
		atual.quantidade++;
		const nome = [linha.bairro, linha.cidade].filter(Boolean).join(" · ");
		if (!atual.bairros.includes(nome)) atual.bairros.push(nome);
		grupos.set(regiao.codigo, atual);
	}
	const [{ total, imoveis }, tipos] = await Promise.all([
		repositorio.buscar(executor, criterios, {
			limite: POR_PAGINA,
			deslocamento: (pagina - 1) * POR_PAGINA,
		}),
		repositorio.tiposPublicados(executor),
	]);
	return {
		dados: imoveis.map(publico),
		tipos,
		regioes: [...grupos.values()],
		total,
		page: pagina,
		paginas: Math.ceil(total / POR_PAGINA),
	};
}

/**
 * Ficha pública de um imóvel publicado.
 *
 * @param id - Id do imóvel.
 *
 * @returns O imóvel público, ou `undefined` fora da vitrine.
 */
export async function detalhar(id: string) {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return undefined;
	const imovel = await repositorio.publicado(conexaoPadrao().executor, id);
	return imovel ? publico(imovel) : undefined;
}

/**
 * Se a foto é de um imóvel que está agora na vitrine ou marcado para os portais.
 *
 * @param objetoId - Id do objeto.
 *
 * @returns `true` quando qualquer pessoa pode vê-la.
 */
export async function fotoPublica(objetoId: string) {
	if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(objetoId)) return false;
	return repositorio.fotoPublicada(conexaoPadrao().executor, objetoId);
}

/**
 * Foto guardada de um imóvel publicado no site ou marcado para os portais.
 *
 * @param objetoId - Id do objeto.
 *
 * @returns Tipo, tamanho e o fluxo dos bytes, ou `undefined` quando a foto não é pública.
 */
export async function abrirFoto(objetoId: string) {
	return (await fotoPublica(objetoId)) ? armazenamento.abrir(objetoId) : undefined;
}
