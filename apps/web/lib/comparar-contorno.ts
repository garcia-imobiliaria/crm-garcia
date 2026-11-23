type Ponto = readonly [number, number];

const METROS_POR_GRAU = 111195;

/**
 * Área de um anel no plano, pela fórmula do laço.
 *
 * @param anel - Vértices em metros.
 *
 * @returns Área em metros quadrados.
 */
function areaPlana(anel: readonly Ponto[]) {
	const dobro = anel.reduce((soma, atual, indice) => {
		const [proximoX, proximoY] = anel.at((indice + 1) % anel.length) ?? atual;
		return soma + atual[0] * proximoY - proximoX * atual[1];
	}, 0);
	return Math.abs(dobro) / 2;
}

/**
 * Distância de um ponto ao segmento entre `inicio` e `fim`.
 *
 * @param ponto - Ponto em metros.
 * @param inicio - Início do segmento.
 * @param fim - Fim do segmento.
 *
 * @returns Distância em metros.
 */
function distanciaAoSegmento(ponto: Ponto, inicio: Ponto, fim: Ponto) {
	const deltaX = fim[0] - inicio[0],
		deltaY = fim[1] - inicio[1];
	const projecao = Math.max(
		0,
		Math.min(
			1,
			((ponto[0] - inicio[0]) * deltaX + (ponto[1] - inicio[1]) * deltaY) /
				(deltaX * deltaX + deltaY * deltaY || 1),
		),
	);
	return Math.hypot(
		ponto[0] - inicio[0] - projecao * deltaX,
		ponto[1] - inicio[1] - projecao * deltaY,
	);
}

/**
 * Distância simétrica de vértices à borda, em metros, independente do início e sentido do anel.
 *
 * @param primeiro - Contorno em `[longitude, latitude]`.
 * @param segundo - Outro contorno em `[longitude, latitude]`.
 *
 * @returns Se os dois contornos descrevem o mesmo terreno.
 */
export function mesmoTerreno(primeiro: readonly Ponto[], segundo: readonly Ponto[]) {
	const origem = primeiro.at(0);
	if (!origem || primeiro.length < 3 || segundo.length < 3) return false;
	const cosseno = Math.cos((origem[1] * Math.PI) / 180);
	const plano = ([longitude, latitude]: Ponto): Ponto => [
		(longitude - origem[0]) * cosseno * METROS_POR_GRAU,
		(latitude - origem[1]) * METROS_POR_GRAU,
	];
	const anelPrimeiro = primeiro.map(plano),
		anelSegundo = segundo.map(plano);
	const areaPrimeiro = areaPlana(anelPrimeiro),
		areaSegundo = areaPlana(anelSegundo);
	if (
		!areaPrimeiro ||
		Math.abs(areaPrimeiro - areaSegundo) > Math.max(areaPrimeiro, areaSegundo) * 0.03
	)
		return false;
	const margem = Math.min(2, Math.max(0.15, Math.sqrt(areaPrimeiro) * 0.015));
	const vizinhoDe = (anel: readonly Ponto[], referencia: readonly Ponto[]) =>
		anel.every((ponto) =>
			referencia.some(
				(inicio, indice) =>
					distanciaAoSegmento(
						ponto,
						inicio,
						referencia.at((indice + 1) % referencia.length) ?? inicio,
					) <= margem,
			),
		);
	return vizinhoDe(anelPrimeiro, anelSegundo) && vizinhoDe(anelSegundo, anelPrimeiro);
}
