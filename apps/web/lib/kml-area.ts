import type { FichaArea } from "@crm/shared";

/** Baixa as áreas como KML, com pastas, cores e contornos. */
export function exportarAreas(areas: FichaArea[]) {
	const espaco = "http://www.opengis.net/kml/2.2",
		xml = document.implementation.createDocument(espaco, "kml", null);
	function filho(pai: Element, tipo: string, texto?: string) {
		const elemento = xml.createElementNS(espaco, tipo);
		if (texto !== undefined) elemento.textContent = texto;
		pai.appendChild(elemento);
		return elemento;
	}
	const raiz = filho(xml.documentElement, "Document"),
		pastas = new Map<string, Element>();
	for (const area of areas) {
		let pasta = raiz;
		if (area.pasta) {
			pasta = pastas.get(area.pasta) ?? filho(raiz, "Folder");
			if (!pastas.has(area.pasta)) {
				filho(pasta, "name", area.pasta);
				pastas.set(area.pasta, pasta);
			}
		}
		const marca = filho(pasta, "Placemark");
		marca.setAttribute("id", `crm-${area.id}`);
		filho(marca, "name", area.nome);
		const estilo = filho(marca, "Style"),
			cor = area.cor.slice(1),
			bgr = cor.slice(4) + cor.slice(2, 4) + cor.slice(0, 2);
		filho(
			filho(estilo, "LineStyle"),
			"color",
			`ff${
				area.ficha?.linha ?
					area.ficha.linha.slice(5) + area.ficha.linha.slice(3, 5) + area.ficha.linha.slice(1, 3)
				:	bgr
			}`,
		);
		filho(
			filho(estilo, "PolyStyle"),
			"color",
			Math.round(area.opacidade * 2.55)
				.toString(16)
				.padStart(2, "0") + bgr,
		);
		const anel = filho(filho(filho(marca, "Polygon"), "outerBoundaryIs"), "LinearRing");
		filho(
			anel,
			"coordinates",
			[...area.pontos, area.pontos[0]].map((ponto) => ponto.join(",")).join(" "),
		);
	}
	const url = URL.createObjectURL(
		new Blob([new XMLSerializer().serializeToString(xml)], {
			type: "application/vnd.google-earth.kml+xml",
		}),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = "areas-garcia.kml";
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
