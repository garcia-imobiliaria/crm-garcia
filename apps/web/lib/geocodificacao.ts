import type { Coordenada } from "@/lib/tipos";

interface ResultadoGeocodificacao {
	partial_match?: boolean;
	types?: string[];
	geometry?: { location: { toJSON(): Coordenada }; location_type?: string };
}

/** Address fields used to build a geocoding query; `estado` is free text until validated. */
export interface EnderecoGeocodificacao {
	logradouro?: string | null;
	numero?: string | null;
	bairro?: string | null;
	cidade?: string | null;
	estado?: string | null;
	cep?: string | null;
}

/**
 * Builds the geocoding query for an address, or an empty string when it is incomplete.
 *
 * @param imovel - Address fields; street, city and a two-letter state are required.
 *
 * @returns The query text, or "" when the address cannot be geocoded.
 */
export function enderecoGeocodificacao(imovel: EnderecoGeocodificacao) {
	const limpar = (valor: unknown) => String(valor ?? "").trim();
	if (
		!limpar(imovel.logradouro) ||
		!limpar(imovel.cidade) ||
		!/^[a-z]{2}$/i.test(limpar(imovel.estado))
	)
		return "";
	return [
		imovel.logradouro,
		imovel.numero,
		imovel.bairro,
		imovel.cidade,
		limpar(imovel.estado).toUpperCase(),
		imovel.cep,
		"Brasil",
	]
		.map(limpar)
		.filter(Boolean)
		.join(", ");
}

/**
 * Point of a geocoding answer, accepted only for a single exact street-level match.
 *
 * @param results - Geocoder results.
 *
 * @returns The coordinates.
 *
 * @throws {Error} When the match is missing, partial, ambiguous or out of range.
 */
export function pontoGeocodificado(results?: ResultadoGeocodificacao[] | null) {
	const resultado = results?.[0];
	if (
		!results ||
		!resultado ||
		results.length !== 1 ||
		resultado.partial_match ||
		!resultado.types?.some((tipo) => ["street_address", "premise", "subpremise"].includes(tipo))
	)
		throw new Error(
			"O endereço não foi localizado com precisão. Confira o número e ajuste o ponto no mapa.",
		);
	const ponto = resultado.geometry?.location.toJSON();
	if (
		!ponto ||
		!Number.isFinite(ponto.lat) ||
		!Number.isFinite(ponto.lng) ||
		Math.abs(ponto.lat) > 90 ||
		Math.abs(ponto.lng) > 180
	)
		throw new Error("O Google não retornou coordenadas válidas. Ajuste o ponto no mapa.");
	return { ponto, aproximado: resultado.geometry?.location_type !== "ROOFTOP" };
}
