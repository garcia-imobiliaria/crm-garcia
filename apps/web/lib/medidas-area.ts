type Ponto = readonly [number, number];
/** Projeção tangente local para medições aproximadas em terrenos da região. */
export function medidasArea(pontos: readonly Ponto[]) {
	const origem = pontos[0];
	if (!origem) return { area: 0, perimetro: 0, lados: [] as number[] };
	const grau = (6371008.8 * Math.PI) / 180,
		horizontal = grau * Math.cos((origem[1] * Math.PI) / 180);
	const xy = pontos.map(
		([lon, lat]) => [(lon - origem[0]) * horizontal, (lat - origem[1]) * grau] as const,
	);
	let area = 0;
	const lados = xy.map(([x, y], indice) => {
		const [outroX, outroY] = xy[(indice + 1) % xy.length]!;
		area += x * outroY - outroX * y;
		return Math.hypot(outroX - x, outroY - y);
	});
	return {
		area: Math.abs(area) / 2,
		perimetro: lados.reduce((soma, valor) => soma + valor, 0),
		lados,
	};
}
export function resumoMedidas(pontos: readonly Ponto[]) {
	const m = medidasArea(pontos),
		f = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
	return f.format(m.area) + " m² · Perímetro " + f.format(m.perimetro) + " m";
}
