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
		.map((i) => {
			const lat = Number(i.latitude),
				lng = Number(i.longitude),
				s = Math.sin((lat * Math.PI) / 180);
			return {
				...i,
				lat,
				lng,
				x: ((lng + 180) / 360) * escala,
				y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * escala,
			};
		})
		.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
	const grupos: Grupo<T>[] = [];
	for (const p of pontos.sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
		const g = grupos.find((g) => Math.hypot(p.x - g.x, p.y - g.y) <= raio);
		if (g) {
			g.itens.push(p);
			const n = g.itens.length;
			g.x += (p.x - g.x) / n;
			g.y += (p.y - g.y) / n;
			g.lat += (p.lat - g.lat) / n;
			g.lng += (p.lng - g.lng) / n;
		} else grupos.push({ x: p.x, y: p.y, lat: p.lat, lng: p.lng, itens: [p] });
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
	const rad = (x: number) => (x * Math.PI) / 180;
	const distancia = (a: ComCoordenadas, b: ComCoordenadas) => {
		const lat = rad(Number(b.latitude) - Number(a.latitude)),
			lng = rad(Number(b.longitude) - Number(a.longitude));
		const h =
			Math.sin(lat / 2) ** 2 +
			Math.cos(rad(Number(a.latitude))) *
				Math.cos(rad(Number(b.latitude))) *
				Math.sin(lng / 2) ** 2;
		return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
	};
	let maior: T[] = [];
	for (const centro of itens) {
		const proximos = itens.filter((i) => distancia(centro, i) <= 25);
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
	const p = [
		...new Map(itens.map((i) => [`${i.lat},${i.lng}`, { lat: i.lat, lng: i.lng }])).values(),
	].sort((a, b) => a.lng - b.lng || a.lat - b.lat);
	const cruz = (a: Coordenada, b: Coordenada, c: Coordenada) =>
		(b.lng - a.lng) * (c.lat - a.lat) - (b.lat - a.lat) * (c.lng - a.lng);
	const metade = (lista: Coordenada[]) => {
		const h: Coordenada[] = [];
		for (const x of lista) {
			for (let a = h.at(-2), b = h.at(-1); a && b && cruz(a, b, x) <= 0; a = h.at(-2), b = h.at(-1))
				h.pop();
			h.push(x);
		}
		return h;
	};
	const a = metade(p),
		b = metade([...p].reverse());
	a.pop();
	b.pop();
	const hull = [...a, ...b];
	if (hull.length >= 3) return hull;
	const margem = 0.00012,
		s = Math.min(...p.map((x) => x.lat)) - margem,
		n = Math.max(...p.map((x) => x.lat)) + margem,
		w = Math.min(...p.map((x) => x.lng)) - margem,
		e = Math.max(...p.map((x) => x.lng)) + margem;
	return [
		{ lat: s, lng: w },
		{ lat: n, lng: w },
		{ lat: n, lng: e },
		{ lat: s, lng: e },
	];
}
