import { medidasArea } from "./medidas-area";

import type { FichaArea } from "@crm/shared";

/** Etiquetas paralelas às arestas, deslocadas para o exterior conforme a orientação do polígono. */
export function etiquetasArea(mapa: google.maps.Map, area: FichaArea) {
	const pontos = area.pontos,
		zoom = mapa.getZoom() ?? 16,
		font = Math.min(12, Math.max(6, zoom - 8)) * 1.1,
		rad = Math.PI / 180;
	const orientacao = pontos.reduce((total, atual, indice) => {
		const proximo = pontos[(indice + 1) % pontos.length];
		return total + atual[0] * proximo[1] - proximo[0] * atual[1];
	}, 0);
	const lados = medidasArea(pontos).lados;
	return pontos.map((inicio, indice) => {
		const fim = pontos[(indice + 1) % pontos.length],
			horizontal = fim[0] - inicio[0],
			vertical =
				(Math.log(Math.tan(Math.PI / 4 + (fim[1] * rad) / 2)) -
					Math.log(Math.tan(Math.PI / 4 + (inicio[1] * rad) / 2))) /
				rad;
		const comprimento = Math.hypot(horizontal, vertical) || 1,
			deslocamento = (360 / (256 * 2 ** zoom)) * (font + 8),
			sinal = orientacao >= 0 ? 1 : -1;
		let angulo = Math.atan2(-vertical, horizontal) / rad;
		if (angulo > 90) angulo -= 180;
		if (angulo < -90) angulo += 180;
		const texto = `${lados[indice].toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m`;
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="110" height="110"><g transform="rotate(${angulo} 55 55)"><rect x="16" y="43" width="78" height="22" rx="3" fill="black" fill-opacity="0.5"/><text x="55" y="59" text-anchor="middle" font-family="sans-serif" font-size="${font}" fill="white">${texto}</text></g></svg>`;
		const local = {
			lng: (inicio[0] + fim[0]) / 2 + ((sinal * vertical) / comprimento) * deslocamento,
			lat:
				(inicio[1] + fim[1]) / 2 -
				((sinal * horizontal) / comprimento) *
					deslocamento *
					Math.cos(((inicio[1] + fim[1]) / 2) * rad),
		};
		class Etiqueta extends google.maps.OverlayView {
			elemento = document.createElement("img");
			onAdd() {
				this.elemento.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
				this.elemento.alt = "";
				this.elemento.style.cssText =
					"position:absolute;width:110px;height:110px;pointer-events:none;transform:translate(-50%,-50%)";
				this.getPanes()?.floatPane.append(this.elemento);
			}
			draw() {
				const pixel = this.getProjection().fromLatLngToDivPixel(new google.maps.LatLng(local));
				if (pixel) {
					this.elemento.style.left = `${pixel.x}px`;
					this.elemento.style.top = `${pixel.y}px`;
				}
			}
			onRemove() {
				this.elemento.remove();
			}
		}
		const etiqueta = new Etiqueta();
		etiqueta.setMap(mapa);
		return etiqueta;
	});
}
