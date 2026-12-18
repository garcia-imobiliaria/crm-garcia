/** A released version and what users notice in it, from `NOVIDADES.md`. */
export interface Novidade {
	/** Version, such as `0.2.3`. */
	versao: string;

	/** Release date as `YYYY-MM-DD`. */
	data: string;

	/** One pt-BR line per noticeable change; empty when the release changed nothing visible. */
	itens: string[];
}

const CABECALHO = /^## \[([^\]]+)\] - (\d{4}-\d{2}-\d{2})\s*$/;

/**
 * Reads the dated sections of `NOVIDADES.md`. `## [Unreleased]` is left out: it is not released.
 *
 * @param texto - Content of `NOVIDADES.md`.
 *
 * @returns The released versions in file order (newest first).
 */
export function lerNovidades(texto: string): Novidade[] {
	const novidades: Novidade[] = [];
	let atual: Novidade | null = null;
	for (const linha of texto.split("\n")) {
		if (linha.startsWith("## ")) {
			const cabecalho = CABECALHO.exec(linha);
			atual = cabecalho ? { versao: cabecalho[1], data: cabecalho[2], itens: [] } : null;
			if (atual) novidades.push(atual);
			continue;
		}
		const item = /^\s*-\s+(.+?)\s*$/.exec(linha)?.[1];
		if (atual && item !== undefined) atual.itens.push(item);
	}
	return novidades;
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
export function novidadesDaVersao(novidades: Novidade[], versao: string): string[] {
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
