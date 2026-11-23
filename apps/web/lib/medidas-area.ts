type Ponto = readonly [number, number];

/** Projeção tangente local para medições aproximadas em terrenos da região. */
export function medidasArea(pontos: readonly Ponto[]) {
	const origem = pontos.at(0);
	if (!origem) return { area: 0, perimetro: 0, lados: [] as number[] };
	const grau = (6371008.8 * Math.PI) / 180,
		horizontal = grau * Math.cos((origem[1] * Math.PI) / 180);
	const plano = pontos.map(
		([lon, lat]) => [(lon - origem[0]) * horizontal, (lat - origem[1]) * grau] as const,
	);
	let area = 0;
	const lados = plano.map(([leste, norte], indice) => {
		const [outroLeste, outroNorte] = plano.at((indice + 1) % plano.length) ?? [leste, norte];
		area += leste * outroNorte - outroLeste * norte;
		return Math.hypot(outroLeste - leste, outroNorte - norte);
	});
	return {
		area: Math.abs(area) / 2,
		perimetro: lados.reduce((soma, valor) => soma + valor, 0),
		lados,
	};
}

/** Área e perímetro formatados para a ficha. */
export function resumoMedidas(pontos: readonly Ponto[]) {
	const medidas = medidasArea(pontos),
		formato = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
	return `${formato.format(medidas.area)} m² · Perímetro ${formato.format(medidas.perimetro)} m`;
}
