import type { CamposImovel } from "../comum/tipos";

// Grade fixa de ~1 km: a mesma área em todas as consultas, sem deslocamentos
// aleatórios que permitiriam recuperar o endereço pela média de várias respostas.

/** Região aproximada (célula de ~1 km) usada no mapa público no lugar das coordenadas exatas. */
function regiaoPublica(imovel: Pick<CamposImovel, "latitude" | "longitude">) {
	if (imovel.latitude == null || imovel.longitude == null) return null;
	const lat = Number(imovel.latitude),
		lng = Number(imovel.longitude);
	if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
		return null;
	const linha = Math.floor(lat * 100),
		coluna = Math.floor(lng * 100);
	return {
		codigo: `${linha}:${coluna}`,
		lat: Number(((linha + 0.5) / 100).toFixed(3)),
		lng: Number(((coluna + 0.5) / 100).toFixed(3)),
		raio: 900,
	};
}
export { regiaoPublica };
