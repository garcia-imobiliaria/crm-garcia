import type { Imovel } from "../tipos";

// Grade fixa de ~1 km: a mesma área em todas as consultas, sem deslocamentos
// aleatórios que permitiriam recuperar o endereço pela média de várias respostas.

/** Região aproximada (célula de ~1 km) usada no mapa público no lugar das coordenadas exatas. */
function regiaoPublica(i: Pick<Imovel, "latitude" | "longitude">) {
	if (i.latitude == null || i.longitude == null) return null;
	const lat = Number(i.latitude),
		lng = Number(i.longitude);
	if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
		return null;
	const y = Math.floor(lat * 100),
		x = Math.floor(lng * 100);
	return {
		codigo: `${y}:${x}`,
		lat: Number(((y + 0.5) / 100).toFixed(3)),
		lng: Number(((x + 0.5) / 100).toFixed(3)),
		raio: 900,
	};
}
export { regiaoPublica };
