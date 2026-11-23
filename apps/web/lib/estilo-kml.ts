/** Resolve estilos locais, incluindo o estilo normal dos arquivos exportados pelo Earth. */
export function atributosKml(marca: Element) {
	const filho = (pai: Element | null, nome: string) =>
		Array.from(pai?.children ?? []).find((elemento) => elemento.localName === nome) ?? null;
	const estilos = Array.from(marca.ownerDocument.getElementsByTagName("*")).filter(
		(elemento) =>
			elemento.hasAttribute("id") ||
			elemento.hasAttributeNS("http://www.opengis.net/kml/2.2", "id"),
	);
	function resolver(elemento: Element | null, nivel = 0): Element | null {
		if (!elemento || nivel > 5) return null;
		if (elemento.localName === "Style") return elemento;
		const direto = filho(elemento, "Style");
		if (direto) return direto;
		const par = Array.from(elemento.children).find(
			(item) => item.localName === "Pair" && filho(item, "key")?.textContent === "normal",
		);
		const url = filho(par ?? elemento, "styleUrl")?.textContent.trim();
		return url?.startsWith("#") ?
				resolver(
					estilos.find(
						(candidato) =>
							(candidato.getAttribute("id") ??
								candidato.getAttributeNS("http://www.opengis.net/kml/2.2", "id")) === url.slice(1),
					) ?? null,
					nivel + 1,
				)
			:	null;
	}
	const estilo = resolver(marca),
		hex = filho(filho(estilo, "PolyStyle"), "color")?.textContent.trim();
	let pai = marca.parentElement;
	while (pai && pai.localName !== "Folder") pai = pai.parentElement;
	const contorno = filho(filho(estilo, "LineStyle"), "color")?.textContent.trim();
	const pasta = filho(pai, "name")?.textContent.trim();
	return {
		...((
			contorno &&
			contorno.slice(2).toLowerCase() !== hex?.slice(2).toLowerCase() &&
			/^[0-9a-f]{8}$/i.test(contorno)
		) ?
			{ ficha: { linha: `#${contorno.slice(6)}${contorno.slice(4, 6)}${contorno.slice(2, 4)}` } }
		:	{}),
		...(pasta ? { pasta } : {}),
		...(hex && /^[0-9a-f]{8}$/i.test(hex) ?
			{
				cor: `#${hex.slice(6)}${hex.slice(4, 6)}${hex.slice(2, 4)}`,
				opacidade: Math.round((Number.parseInt(hex.slice(0, 2), 16) * 100) / 255),
			}
		:	{}),
	};
}
