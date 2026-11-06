import type { Page } from "@playwright/test";

/** Minimal map boundary for testing CRM interactions without calling Google. */
export async function mapaLocal(page: Page) {
	await page.addInitScript(() => {
		class Coordenada {
			constructor(
				public latitude: number,
				public longitude: number,
			) {}
			lat() {
				return this.latitude;
			}
			lng() {
				return this.longitude;
			}
			equals(outro: Coordenada) {
				return this.latitude === outro.latitude && this.longitude === outro.longitude;
			}
			toJSON() {
				return { lat: this.latitude, lng: this.longitude };
			}
		}
		class Eventos {
			eventos = new Map<string, Set<(evento: unknown) => void>>();
			addListener(nome: string, acao: (evento: unknown) => void) {
				const lista = this.eventos.get(nome) ?? new Set();
				lista.add(acao);
				this.eventos.set(nome, lista);
				return { remove: () => lista.delete(acao) };
			}
			disparar(nome: string, evento: unknown) {
				this.eventos.get(nome)?.forEach((acao) => acao(evento));
			}
		}
		class Mapa extends Eventos {
			zoom = 15;
			centro = new Coordenada(-7, -35);
			constructor(public elemento: HTMLElement) {
				super();
				elemento.dataset.mapaLocal = "true";
				elemento.addEventListener("click", (evento) =>
					this.disparar("click", {
						latLng: new Coordenada(-7 + evento.offsetY / 10000, -35 + evento.offsetX / 10000),
					}),
				);
			}
			getBounds() {
				return undefined;
			}
			getDiv() {
				return this.elemento;
			}
			getCenter() {
				return this.centro;
			}
			getZoom() {
				return this.zoom;
			}
			setCenter(local: { lat: number; lng: number }) {
				this.centro = new Coordenada(local.lat, local.lng);
			}
			setZoom(zoom: number) {
				this.zoom = zoom;
			}
			setMapTypeId() {}
			setOptions() {}
			fitBounds() {}
		}
		class Limites {
			pontos: unknown[] = [];
			extend(ponto: unknown) {
				this.pontos.push(ponto);
				return this;
			}
			getNorthEast() {
				return new Coordenada(0, 0);
			}
			getSouthWest() {
				return new Coordenada(-1, -1);
			}
			getCenter() {
				return new Coordenada(-7, -35);
			}
			isEmpty() {
				return !this.pontos.length;
			}
			toUrlValue() {
				return JSON.stringify(this.pontos);
			}
		}
		class Objeto extends Eventos {
			constructor(..._args: unknown[]) {
				super();
			}
			setMap() {}
			close() {}
			setContent() {}
			setPosition() {}
			open() {}
			getPath() {
				return { getArray: () => [], addListener: () => ({ remove() {} }) };
			}
		}
		class Poligono extends Objeto {
			elemento: HTMLButtonElement;
			constructor(opcoes: { map: Mapa; paths: unknown }) {
				super();
				this.elemento = document.createElement("button");
				this.elemento.type = "button";
				this.elemento.dataset.poligono = JSON.stringify(opcoes.paths);
				this.elemento.textContent = "Selecionar contorno de teste";
				this.elemento.style.cssText = "position:relative;top:90px";
				opcoes.map.getDiv().append(this.elemento);
				this.elemento.onclick = (evento) => {
					evento.stopPropagation();
					this.disparar("click", { latLng: new Coordenada(-7, -35) });
				};
			}
			setMap() {
				this.elemento.remove();
			}
		}
		class Janela extends Objeto {
			elemento = document.createElement("div");
			conteudo: HTMLElement | null = null;
			mapa: Mapa | null = null;
			setContent(conteudo: HTMLElement) {
				this.conteudo = conteudo;
				this.elemento.replaceChildren(conteudo);
			}
			setPosition() {}
			open(opcoes: { map: Mapa }) {
				this.mapa = opcoes.map;
				this.mapa.getDiv().append(this.elemento);
			}
			close() {
				this.elemento.remove();
			}
			getContent() {
				return this.conteudo;
			}
		}
		class Camada extends Objeto {
			getProjection() {
				return {
					fromContainerPixelToLatLng: (ponto: { x: number; y: number }) =>
						new Coordenada(-7 + ponto.y / 10000, -35 + ponto.x / 10000),
				};
			}
		}
		const maps = {
			Map: Mapa,
			Marker: Objeto,
			Polygon: Poligono,
			Polyline: Objeto,
			InfoWindow: Janela,
			OverlayView: Camada,
			LatLngBounds: Limites,
			Point: class {
				constructor(
					public x: number,
					public y: number,
				) {}
			},
			Size: class {},
			SymbolPath: { CIRCLE: 0 },
			event: {
				clearInstanceListeners() {},
				addListenerOnce() {
					return { remove() {} };
				},
				trigger() {},
			},
			importLibrary: async () => ({
				Map: Mapa,
				AdvancedMarkerElement: Objeto,
				Polygon: Poligono,
				InfoWindow: Janela,
			}),
		};
		Object.assign(window, { google: { maps } });
	});
}
