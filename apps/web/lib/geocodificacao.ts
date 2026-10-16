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
 * @param i - Address fields; street, city and a two-letter state are required.
 *
 * @returns The query text, or "" when the address cannot be geocoded.
 */
export function enderecoGeocodificacao(i: EnderecoGeocodificacao) {
	const limpar = (v: unknown) => String(v ?? "").trim();
	if (!limpar(i.logradouro) || !limpar(i.cidade) || !/^[a-z]{2}$/i.test(limpar(i.estado)))
		return "";
	return [
		i.logradouro,
		i.numero,
		i.bairro,
		i.cidade,
		limpar(i.estado).toUpperCase(),
		i.cep,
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
	const r = results?.[0];
	if (
		!results ||
		!r ||
		results.length !== 1 ||
		r.partial_match ||
		!r.types?.some((t) => ["street_address", "premise", "subpremise"].includes(t))
	)
		throw Error(
			"O endereço não foi localizado com precisão. Confira o número e ajuste o ponto no mapa.",
		);
	const p = r.geometry?.location.toJSON();
	if (
		!p ||
		!Number.isFinite(p.lat) ||
		!Number.isFinite(p.lng) ||
		Math.abs(p.lat) > 90 ||
		Math.abs(p.lng) > 180
	)
		throw Error("O Google não retornou coordenadas válidas. Ajuste o ponto no mapa.");
	return { ponto: p, aproximado: r.geometry?.location_type !== "ROOFTOP" };
}
