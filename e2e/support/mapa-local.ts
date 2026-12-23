import type { Page } from "@playwright/test";

/** Visible area the local map reports, like `google.maps.LatLngBounds.toJSON()`. */
interface LimitesLocais {
	north: number;
	south: number;
	east: number;
	west: number;
}

/**
 * Minimal map boundary for testing CRM interactions without calling Google.
 *
 * @param page - Test page.
 * @param opcoes - Options of the local map.
 * @param opcoes.limites - Visible area to report after framing the points, as Google's map does
 *   on `idle`; without it the map reports none and the list ignores the map.
 */
export async function mapaLocal(page: Page, opcoes: { limites?: LimitesLocais } = {}) {
	await page.addInitScript(({ limites }) => {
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
		const ouvinteInerte = {
			remove() {
				/* Nada a desfazer no mapa local. */
			},
		};
		class Eventos {
			eventos = new Map<string, Set<(evento: unknown) => void>>();
			addListener(nome: string, acao: (evento: unknown) => void) {
				const lista = this.eventos.get(nome) ?? new Set();
				lista.add(acao);
				this.eventos.set(nome, lista);
				return { remove: () => lista.delete(acao) };
			}
			disparar(nome: string, evento: unknown) {
				this.eventos.get(nome)?.forEach((acao) => {
					acao(evento);
				});
			}
		}
		class Mapa extends Eventos {
			zoom = 15;
			centro = new Coordenada(-7, -35);
			tipo = "satellite";
			opcoes: Record<string, unknown> = {};
			enquadramentos = 0;
			constructor(
				public elemento: HTMLElement,
				inicio: { backgroundColor?: string } = {},
			) {
				super();
				elemento.dataset.mapaLocal = "true";
				// Until the tiles arrive, Google paints its own light grey unless told otherwise.
				elemento.style.backgroundColor = inicio.backgroundColor ?? "#e5e3df";
				elemento.addEventListener("click", (evento) => {
					this.disparar("click", {
						latLng: new Coordenada(-7 + evento.offsetY / 10000, -35 + evento.offsetX / 10000),
					});
				});
			}
			getBounds() {
				return limites ? { toJSON: () => limites } : undefined;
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
			setMapTypeId(tipo: string) {
				this.tipo = tipo;
			}
			setOptions(opcoes: Record<string, unknown>) {
				this.opcoes = { ...this.opcoes, ...opcoes };
			}
			fitBounds() {
				this.enquadramentos++;
				// Google's map reports the new view once it settles.
				setTimeout(() => {
					this.disparar("idle", undefined);
				}, 0);
			}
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

		/** Objeto desenhado no mapa: guarda o mapa atual, sem desenhar nada. */
		class Objeto extends Eventos {
			mapa: unknown = null;
			constructor(opcoes?: { map?: unknown }) {
				super();
				this.mapa = opcoes?.map ?? null;
			}
			setMap(mapa: unknown) {
				this.mapa = mapa;
			}
			getPath() {
				return { getArray: () => [], addListener: () => ouvinteInerte };
			}
		}
		class Poligono extends Objeto {
			elemento: HTMLButtonElement;
			constructor(opcoes: { map: Mapa; paths: unknown }) {
				super(opcoes);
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
			setMap(mapa: unknown) {
				super.setMap(mapa);
				if (!mapa) this.elemento.remove();
			}
		}
		class Janela extends Eventos {
			elemento = document.createElement("div");
			conteudo: HTMLElement | null = null;
			posicao: unknown = null;
			mapa: Mapa | null = null;
			setContent(conteudo: HTMLElement) {
				this.conteudo = conteudo;
				this.elemento.replaceChildren(conteudo);
			}
			setPosition(posicao: unknown) {
				this.posicao = posicao;
			}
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

		/** Marcador avançado: um elemento DOM, como no Google Maps. */
		class Marcador extends EventTarget {
			map: unknown;
			position: unknown;
			constructor(opcoes: { map?: unknown; position?: unknown } = {}) {
				super();
				this.map = opcoes.map ?? null;
				this.position = opcoes.position ?? null;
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

		/** Aceita `(lat, lng)` ou um literal `{ lat, lng }`, como `google.maps.LatLng`. */
		class LatLng extends Coordenada {
			constructor(origem: number | { lat: number; lng: number }, longitude = 0) {
				if (typeof origem === "number") super(origem, longitude);
				else super(origem.lat, origem.lng);
			}
		}
		class Ponto {
			constructor(
				public x: number,
				public y: number,
			) {}
		}
		const marker = { AdvancedMarkerElement: Marcador };
		const bibliotecas: Record<string, unknown> = {
			maps: { Map: Mapa, Polygon: Poligono, InfoWindow: Janela },
			marker,
		};
		const maps = {
			Map: Mapa,
			Polygon: Poligono,
			Polyline: Objeto,
			InfoWindow: Janela,
			OverlayView: Camada,
			LatLngBounds: Limites,
			LatLng,
			Point: Ponto,
			marker,
			event: {
				clearInstanceListeners() {
					/* Os ouvintes do mapa local somem com o objeto. */
				},
				addListenerOnce() {
					return ouvinteInerte;
				},
				trigger() {
					/* O mapa local não propaga eventos sintéticos. */
				},
			},
			importLibrary: (nome: string) => Promise.resolve(bibliotecas[nome] ?? {}),
		};
		Object.assign(window, { google: { maps } });
	}, opcoes);
}
