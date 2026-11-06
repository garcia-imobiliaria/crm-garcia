type Coordenada = readonly [longitude: number, latitude: number];

/** Consulta um contorno simples de terreno, incluindo a divisa. */
export function areaAbrangePin(contorno: readonly Coordenada[], [longitude, latitude]: Coordenada) {
	if (contorno.length < 3) return false;
	let anterior = contorno.at(-1);
	if (!anterior) return false;
	let dentro = false;
	for (const atual of contorno) {
		const [oeste, sul] = anterior;
		const [leste, norte] = atual;
		const cruzamento = (longitude - oeste) * (norte - sul) - (latitude - sul) * (leste - oeste);
		if (
			cruzamento === 0 &&
			longitude >= Math.min(oeste, leste) &&
			longitude <= Math.max(oeste, leste) &&
			latitude >= Math.min(sul, norte) &&
			latitude <= Math.max(sul, norte)
		)
			return true;
		if (sul > latitude !== norte > latitude && cruzamento / (norte - sul) < 0) dentro = !dentro;
		anterior = atual;
	}
	return dentro;
}

/** Distância até a borda em metros, em projeção local; pontos internos também são aceitos. */
export function areaProximaPin(contorno: readonly Coordenada[], ponto: Coordenada, limite = 50) {
	if (contorno.length < 3) return false;
	if (areaAbrangePin(contorno, ponto)) return true;
	const escala = (Math.PI * 6371008.8) / 180;
	const projetar = ([longitude, latitude]: Coordenada) =>
		[
			(longitude - ponto[0]) * escala * Math.cos((ponto[1] * Math.PI) / 180),
			(latitude - ponto[1]) * escala,
		] as const;
	return contorno.some((atual, indice) => {
		const inicio = projetar(atual),
			fim = projetar(contorno[(indice + 1) % contorno.length] ?? atual);
		const horizontal = fim[0] - inicio[0],
			vertical = fim[1] - inicio[1];
		const comprimento = horizontal ** 2 + vertical ** 2;
		const fracao =
			comprimento ?
				Math.max(0, Math.min(1, -(inicio[0] * horizontal + inicio[1] * vertical) / comprimento))
			:	0;
		return Math.hypot(inicio[0] + fracao * horizontal, inicio[1] + fracao * vertical) <= limite;
	});
}
