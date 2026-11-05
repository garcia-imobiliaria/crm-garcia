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
			Polygon: Objeto,
			Polyline: Objeto,
			InfoWindow: Objeto,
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
			importLibrary: async () => ({ Map: Mapa }),
		};
		Object.assign(window, { google: { maps } });
	});
}
