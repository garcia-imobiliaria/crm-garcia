/** Vértice norte usado como âncora para deixar a janela acima do terreno. */
export function pontaNorte(pontos: readonly (readonly [number, number])[]) {
	const norte = pontos.reduce((melhor, ponto) => (ponto[1] > melhor[1] ? ponto : melhor));
	return { lng: norte[0], lat: norte[1] };
}

/** Texto monoespaçado com fundo proporcional, inclusive nos níveis menores de zoom. */
export function iconeMedida(texto: string, fonte: number, angulo: number) {
	const largura = texto.length * fonte * 0.62 + 4,
		altura = fonte * 1.2 + 2;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="110" height="110"><g transform="rotate(${angulo} 55 55)"><rect x="${55 - largura / 2}" y="${55 - altura / 2}" width="${largura}" height="${altura}" rx="2" fill="black" fill-opacity="0.75"/><text x="55" y="55" dominant-baseline="central" text-anchor="middle" font-family="monospace" font-size="${fonte}" fill="white">${texto}</text></g></svg>`;
}

/**
 * Escala comum das medidas, quinze por cento maior que a versão anterior.
 *
 * @param zoom - Nível de aproximação do mapa.
 *
 * @returns Tamanho da fonte em pixels.
 */
export function fonteMedida(zoom: number) {
	return Math.min(12, Math.max(6, zoom - 8)) * 1.21 * 1.15;
}
