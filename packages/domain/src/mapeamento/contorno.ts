type Coordenada = readonly [longitude: number, latitude: number];

/** Consulta um contorno simples de terreno, incluindo a divisa. */
export function areaAbrangePin(contorno: readonly Coordenada[], [longitude, latitude]: Coordenada) {
	if (contorno.length < 3) return false;
	let anterior = contorno[contorno.length - 1]!;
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
