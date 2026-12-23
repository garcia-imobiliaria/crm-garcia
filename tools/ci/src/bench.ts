/** Response times of one route, in milliseconds. */
export interface TemposDaRota {
	p50_ms: number;
	p95_ms: number;
}

/** One benchmark run (`bun run bench`), or the median of several. */
export interface Medicao {
	/** `Bun.version` that built and ran the stack. */
	bun: string;

	/** `next build` of the panel. */
	build_ms: number;

	/** From starting the stack (database, API, panel) until the panel answers `/login`. */
	inicio_ms: number;

	/** Resident memory of the stack's processes before the first measured request. */
	memoria_ociosa_mb: number;

	/** Resident memory of the stack's processes after every route was measured. */
	memoria_apos_carga_mb: number;

	/** Response times by route. */
	rotas: Record<string, TemposDaRota>;
}

/**
 * Nearest-rank percentile.
 *
 * @param valores - Samples, in any order.
 * @param posto - Percentile from 1 to 100.
 *
 * @returns The sample at that rank.
 */
export function percentil(valores: readonly number[], posto: number): number {
	if (valores.length === 0) throw new Error("Percentil sem amostras.");
	const ordenados = valores.toSorted((primeiro, segundo) => primeiro - segundo);
	const indice = Math.max(0, Math.ceil((posto / 100) * ordenados.length) - 1);
	return ordenados[indice] ?? 0;
}

/**
 * Median of each number across runs of the same Bun version, so one noisy run does not decide.
 *
 * @param rodadas - Runs, at least one.
 *
 * @returns A run whose every number is the median of that number across the runs.
 */
export function medianaDasRodadas(rodadas: readonly Medicao[]): Medicao {
	const [primeira] = rodadas;
	if (!primeira) throw new Error("Nenhuma rodada para resumir.");
	if (rodadas.some((rodada) => rodada.bun !== primeira.bun))
		throw new Error("Rodadas de versões diferentes do Bun.");
	const mediana = (ler: (rodada: Medicao) => number | undefined) =>
		percentil(
			rodadas.map((rodada) => ler(rodada) ?? Number.NaN).filter((valor) => !Number.isNaN(valor)),
			50,
		);
	return {
		bun: primeira.bun,
		build_ms: mediana((rodada) => rodada.build_ms),
		inicio_ms: mediana((rodada) => rodada.inicio_ms),
		memoria_ociosa_mb: mediana((rodada) => rodada.memoria_ociosa_mb),
		memoria_apos_carga_mb: mediana((rodada) => rodada.memoria_apos_carga_mb),
		rotas: Object.fromEntries(
			Object.keys(primeira.rotas).map((rota) => [
				rota,
				{
					p50_ms: mediana((rodada) => rodada.rotas[rota]?.p50_ms),
					p95_ms: mediana((rodada) => rodada.rotas[rota]?.p95_ms),
				},
			]),
		),
	};
}

/**
 * Relative change, signed, with one decimal.
 *
 * @param antes - Value before.
 * @param depois - Value after.
 *
 * @returns For example `-10.0%` or `+25.0%`.
 */
function variacao(antes: number, depois: number): string {
	const percentual = ((depois - antes) / antes) * 100;
	const texto = `${percentual.toFixed(1)}%`;
	return percentual > 0 ? `+${texto}` : texto.replace(/^-0\.0%$/, "0.0%");
}

/**
 * Markdown table for a pull request: each metric before and after, and its change.
 *
 * @param antes - Median run on the current version.
 * @param depois - Median run on the new version.
 *
 * @returns The table, without a trailing newline.
 */
export function tabelaComparativa(antes: Medicao, depois: Medicao): string {
	const linha = (metrica: string, valorAntes: number, valorDepois: number, unidade: string) =>
		`| ${metrica} | ${String(Math.round(valorAntes))} ${unidade} | ${String(Math.round(valorDepois))} ${unidade} | ${variacao(valorAntes, valorDepois)} |`;
	const rotas = Object.entries(antes.rotas).flatMap(([rota, tempos]) => {
		const novos = depois.rotas[rota];
		if (!novos) return [];
		return [
			linha(`\`${rota}\` p50`, tempos.p50_ms, novos.p50_ms, "ms"),
			linha(`\`${rota}\` p95`, tempos.p95_ms, novos.p95_ms, "ms"),
		];
	});
	return [
		`| Metric | Bun ${antes.bun} | Bun ${depois.bun} | Change |`,
		"| --- | ---: | ---: | ---: |",
		linha("Build", antes.build_ms, depois.build_ms, "ms"),
		linha("Start until ready", antes.inicio_ms, depois.inicio_ms, "ms"),
		linha("Memory, idle", antes.memoria_ociosa_mb, depois.memoria_ociosa_mb, "MB"),
		linha("Memory, after load", antes.memoria_apos_carga_mb, depois.memoria_apos_carga_mb, "MB"),
		...rotas,
	].join("\n");
}
