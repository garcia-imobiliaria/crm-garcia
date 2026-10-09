export function enderecoGeocodificacao(i) {
	const limpar = (v) => String(v ?? "").trim();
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
export function pontoGeocodificado(results) {
	const r = results?.[0];
	if (
		!r ||
		results.length !== 1 ||
		r.partial_match ||
		!r.types?.some((t) => ["street_address", "premise", "subpremise"].includes(t))
	)
		throw Error(
			"O endereço não foi localizado com precisão. Confira o número e ajuste o ponto no mapa.",
		);
	const p = r.geometry?.location?.toJSON();
	if (
		!p ||
		!Number.isFinite(p.lat) ||
		!Number.isFinite(p.lng) ||
		Math.abs(p.lat) > 90 ||
		Math.abs(p.lng) > 180
	)
		throw Error("O Google não retornou coordenadas válidas. Ajuste o ponto no mapa.");
	return { ponto: p, aproximado: r.geometry.location_type !== "ROOFTOP" };
}
