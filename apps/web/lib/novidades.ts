/** Part of the product a line is about; a line of `NOVIDADES.md` may be about both. */
export type Area = "painel" | "site";

/** One noticeable change. */
export interface ItemNovidade {
	/** The pt-BR line, with the Markdown subset that {@link lerTrechos} reads. */
	texto: string;

	/** Groups that list the line, at least one. */
	areas: Area[];
}

/** A released version and what users notice in it, from `NOVIDADES.md`. */
export interface Novidade {
	/** Version, such as `0.2.3`. */
	versao: string;

	/** Release date as `YYYY-MM-DD`. */
	data: string;

	/** One item per noticeable change; empty when the release changed nothing visible. */
	itens: ItemNovidade[];
}

/** Piece of a line, ready to be rendered. */
export type Trecho =
	| { tipo: "texto"; texto: string }
	| { tipo: "codigo"; texto: string }
	| { tipo: "negrito"; trechos: Trecho[] }
	| { tipo: "link"; rota: string; trechos: Trecho[] };

const CABECALHO = /^## \[([^\]]+)\] - (\d{4}-\d{2}-\d{2})\s*$/;

/**
 * `code`, **bold** or [text](/route). A route starts with a single "/": "//" and "/\" leave the
 * site, so they do not match and stay as text.
 */
const MARCACAO =
	/`(?<codigo>[^`]+)`|\*\*(?<negrito>.+?)\*\*|\[(?<rotulo>[^\]]+)\]\((?<rota>\/(?![/\\])[^\s\\)]*)\)/g;

/**
 * Adds a line to a version, or adds the area to the line it already has.
 *
 * @param novidade - Version being read.
 * @param texto - The line, without its marker.
 * @param area - Group the line was found in.
 */
function juntarItem(novidade: Novidade, texto: string, area: Area): void {
	const item = novidade.itens.find((existente) => existente.texto === texto);
	if (!item) novidade.itens.push({ texto, areas: [area] });
	else if (!item.areas.includes(area)) item.areas.push(area);
}

/**
 * Reads the dated sections of `NOVIDADES.md`. `## [Unreleased]` is left out: it is not released.
 * Lines sit under `### Painel` or `### Site`; a line outside `### Site` counts as Painel.
 *
 * @param texto - Content of `NOVIDADES.md`.
 *
 * @returns The released versions in file order (newest first).
 */
export function lerNovidades(texto: string): Novidade[] {
	const novidades: Novidade[] = [];
	let atual: Novidade | null = null;
	let area: Area = "painel";
	for (const linha of texto.split("\n")) {
		if (linha.startsWith("## ")) {
			const cabecalho = CABECALHO.exec(linha);
			atual = cabecalho ? { versao: cabecalho[1], data: cabecalho[2], itens: [] } : null;
			if (atual) novidades.push(atual);
			area = "painel";
			continue;
		}
		if (linha.startsWith("### ")) {
			area = linha.slice(4).trim() === "Site" ? "site" : "painel";
			continue;
		}
		const item = /^\s*-\s+(.+?)\s*$/.exec(linha)?.[1];
		if (atual && item !== undefined) juntarItem(atual, item, area);
	}
	return novidades;
}

/**
 * Splits a line into text, code, bold and internal links. Everything else, raw HTML and unclosed
 * markers included, stays as text.
 *
 * @param linha - A line of `NOVIDADES.md`, or the inside of one of its pieces.
 *
 * @returns The pieces in order.
 */
export function lerTrechos(linha: string): Trecho[] {
	const trechos: Trecho[] = [];
	let fim = 0;
	for (const achado of linha.matchAll(MARCACAO)) {
		// A group that did not take part in the match is absent, which the built-in type omits.
		const grupos: Partial<Record<"codigo" | "negrito" | "rotulo" | "rota", string>> =
			achado.groups ?? {};
		const { codigo, negrito, rotulo, rota } = grupos;
		if (achado.index > fim) trechos.push({ tipo: "texto", texto: linha.slice(fim, achado.index) });
		if (codigo !== undefined) trechos.push({ tipo: "codigo", texto: codigo });
		else if (negrito !== undefined) trechos.push({ tipo: "negrito", trechos: lerTrechos(negrito) });
		else if (rotulo !== undefined && rota !== undefined)
			trechos.push({ tipo: "link", rota, trechos: lerTrechos(rotulo) });
		fim = achado.index + achado[0].length;
	}
	if (fim < linha.length) trechos.push({ tipo: "texto", texto: linha.slice(fim) });
	return trechos;
}

/**
 * Area asked for in the query string.
 *
 * @param valor - Value of `?area=`.
 *
 * @returns The area; null (everything) when it is absent or unknown.
 */
export function lerArea(valor: string | string[] | undefined): Area | null {
	return valor === "painel" || valor === "site" ? valor : null;
}

/**
 * What the page shows for an area.
 *
 * @param novidades - Released versions.
 * @param area - Area asked for; null for everything.
 *
 * @returns The versions with lines of the area, holding only those lines.
 */
export function filtrarNovidades(novidades: Novidade[], area: Area | null): Novidade[] {
	if (area === null) return novidades;
	return novidades
		.map((novidade) => ({
			...novidade,
			itens: novidade.itens.filter((item) => item.areas.includes(area)),
		}))
		.filter((novidade) => novidade.itens.length > 0);
}

/**
 * Version that starts open.
 *
 * @param visiveis - Versions on the page, newest first.
 *
 * @returns The newest of them; undefined when there is none.
 */
export function versaoInicial(visiveis: Novidade[]): string | undefined {
	return visiveis[0]?.versao;
}

/**
 * What the address's anchor, such as `#0.2.5`, asks of the page.
 *
 * @param ancora - `location.hash`.
 * @param visiveis - Versions on the page.
 * @param todas - Every released version.
 *
 * @returns `abrir` for a version on the page, `mostrar-tudo` for one the filter hides, and null
 * when the anchor is not a version.
 */
export function destinoDaAncora(
	ancora: string,
	visiveis: string[],
	todas: string[],
): "abrir" | "mostrar-tudo" | null {
	const versao = ancora.slice(1);
	if (visiveis.includes(versao)) return "abrir";
	return todas.includes(versao) ? "mostrar-tudo" : null;
}

/**
 * Date as the panel shows it.
 *
 * @param data - Date as `YYYY-MM-DD`.
 *
 * @returns The date as `DD/MM/YYYY`.
 */
export function dataDaNovidade(data: string): string {
	return data.split("-").reverse().join("/");
}

/**
 * Notes of one version.
 *
 * @param novidades - Released versions.
 * @param versao - Version to look for.
 *
 * @returns Its items; empty when it has none or is not listed.
 */
export function novidadesDaVersao(novidades: Novidade[], versao: string): ItemNovidade[] {
	return novidades.find((novidade) => novidade.versao === versao)?.itens ?? [];
}

/**
 * Whether the post-update notice should show: only when the current version has notes and this
 * browser has not seen it yet.
 *
 * @param novidades - Released versions.
 * @param versaoAtual - Version the panel is running.
 * @param versaoVista - Version stored in this browser, or null when there is none.
 *
 * @returns True when the notice should show.
 */
export function avisoPendente(
	novidades: Novidade[],
	versaoAtual: string,
	versaoVista: string | null,
): boolean {
	return versaoVista !== versaoAtual && novidadesDaVersao(novidades, versaoAtual).length > 0;
}
