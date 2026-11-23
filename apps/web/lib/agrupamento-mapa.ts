import type { Coordenada } from "@/lib/tipos";

interface ComCoordenadas {
	id?: string | number;
	latitude?: number | string | null;
	longitude?: number | string | null;
}
type Ponto<T> = T & Coordenada & { x: number; y: number };

/** Group of map points close together at one zoom, with its centre in pixels and coordinates. */
export type Grupo<T> = Coordenada & { x: number; y: number; itens: Ponto<T>[] };

/**
 * Groups points by pixel distance; the same set splits as the map zooms in.
 *
 * @param itens - Items with coordinates; items without valid ones are skipped.
 * @param zoom - Map zoom level.
 * @param raio - Distance in pixels that joins two points.
 *
 * @returns The groups, each with its items and centre.
 */
export function agruparPontos<T extends ComCoordenadas>(
	itens: T[],
	zoom: number,
	raio = 22,
): Grupo<T>[] {
	const escala = 256 * 2 ** zoom;
	const pontos = itens
		.map((item) => {
			const lat = Number(item.latitude),
				lng = Number(item.longitude),
				seno = Math.sin((lat * Math.PI) / 180);
			return {
				...item,
				lat,
				lng,
				x: ((lng + 180) / 360) * escala,
				y: (0.5 - Math.log((1 + seno) / (1 - seno)) / (4 * Math.PI)) * escala,
			};
		})
		.filter((ponto) => Number.isFinite(ponto.x) && Number.isFinite(ponto.y));
	const grupos: Grupo<T>[] = [];
	for (const ponto of pontos.sort((primeiro, segundo) =>
		String(primeiro.id).localeCompare(String(segundo.id)),
	)) {
		const grupo = grupos.find(
			(candidato) => Math.hypot(ponto.x - candidato.x, ponto.y - candidato.y) <= raio,
		);
		if (grupo) {
			grupo.itens.push(ponto);
			const quantidade = grupo.itens.length;
			grupo.x += (ponto.x - grupo.x) / quantidade;
			grupo.y += (ponto.y - grupo.y) / quantidade;
			grupo.lat += (ponto.lat - grupo.lat) / quantidade;
			grupo.lng += (ponto.lng - grupo.lng) / quantidade;
		} else grupos.push({ x: ponto.x, y: ponto.y, lat: ponto.lat, lng: ponto.lng, itens: [ponto] });
	}
	return grupos;
}

/**
 * Frames the main concentration of points without fixing the map on one state or city.
 *
 * @param itens - Items with coordinates.
 *
 * @returns The items within 25 km of the densest point when they are the majority, otherwise all items.
 */
export function focoInicial<T extends ComCoordenadas>(itens: T[]): T[] {
	if (itens.length < 3) return itens;
	const radianos = (graus: number) => (graus * Math.PI) / 180;
	const distancia = (origem: ComCoordenadas, destino: ComCoordenadas) => {
		const lat = radianos(Number(destino.latitude) - Number(origem.latitude)),
			lng = radianos(Number(destino.longitude) - Number(origem.longitude));
		const haversine =
			Math.sin(lat / 2) ** 2 +
			Math.cos(radianos(Number(origem.latitude))) *
				Math.cos(radianos(Number(destino.latitude))) *
				Math.sin(lng / 2) ** 2;
		return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(haversine)));
	};
	let maior: T[] = [];
	for (const centro of itens) {
		const proximos = itens.filter((item) => distancia(centro, item) <= 25);
		if (proximos.length > maior.length) maior = proximos;
	}
	return maior.length > itens.length / 2 ? maior : itens;
}

/**
 * Outline of a group for the map highlight: the convex hull, or a small box when the points are aligned.
 *
 * @param itens - Points of the group.
 *
 * @returns The polygon vertices.
 */
export function contornoGrupo(itens: Coordenada[]): Coordenada[] {
	const pontos = [
		...new Map(
			itens.map((item) => [`${item.lat},${item.lng}`, { lat: item.lat, lng: item.lng }]),
		).values(),
	].sort((primeiro, segundo) => primeiro.lng - segundo.lng || primeiro.lat - segundo.lat);
	const cruz = (origem: Coordenada, meio: Coordenada, destino: Coordenada) =>
		(meio.lng - origem.lng) * (destino.lat - origem.lat) -
		(meio.lat - origem.lat) * (destino.lng - origem.lng);
	const metade = (lista: Coordenada[]) => {
		const casca: Coordenada[] = [];
		for (const ponto of lista) {
			for (
				let penultimo = casca.at(-2), ultimo = casca.at(-1);
				penultimo && ultimo && cruz(penultimo, ultimo, ponto) <= 0;
				penultimo = casca.at(-2), ultimo = casca.at(-1)
			)
				casca.pop();
			casca.push(ponto);
		}
		return casca;
	};
	const inferior = metade(pontos),
		superior = metade([...pontos].reverse());
	inferior.pop();
	superior.pop();
	const hull = [...inferior, ...superior];
	if (hull.length >= 3) return hull;
	const margem = 0.00012,
		sul = Math.min(...pontos.map((ponto) => ponto.lat)) - margem,
		norte = Math.max(...pontos.map((ponto) => ponto.lat)) + margem,
		oeste = Math.min(...pontos.map((ponto) => ponto.lng)) - margem,
		leste = Math.max(...pontos.map((ponto) => ponto.lng)) + margem;
	return [
		{ lat: sul, lng: oeste },
		{ lat: norte, lng: oeste },
		{ lat: norte, lng: leste },
		{ lat: sul, lng: leste },
	];
}
