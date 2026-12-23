"use client";

import { useEffect, useRef, useState } from "react";

import { carregarAcervo, dentroArea } from "@/lib/acervo-mapa";
import { agruparPontos, contornoGrupo, focoInicial } from "@/lib/agrupamento-mapa";
import { chaveLocal, recentesPorLocal } from "@/lib/historico-local";
import { fecharAoInteragirFora } from "@/lib/janela-mapa";

import CamadaAreas from "./CamadaAreas";
import { mensagemDeErro } from "./tipos";
import VistaRua from "./VistaRua";

import type { FichaArea } from "@crm/shared";

import type { Imovel } from "@/lib/tipos";

import type { LimitesMapa } from "./tipos";

declare global {
	interface Window {
		crmGoogleReady?: () => void;
		gm_authFailure?: () => void;
	}
}

let carregamento: Promise<typeof google.maps> | null | undefined;

/**
 * Carrega o script do Google Maps uma única vez e devolve o namespace `google.maps`.
 *
 * @param key - Google Maps API key.
 *
 * @returns The `google.maps` namespace once the script is ready.
 */
export function carregarGoogle(key: string): Promise<typeof google.maps> {
	// The types declare `google` always present; before the script loads it is not.
	const pagina: { google?: { maps?: { importLibrary?: unknown } } } = window;
	if (typeof pagina.google?.maps?.importLibrary === "function") return Promise.resolve(google.maps);
	carregamento ??= new Promise<typeof google.maps>((resolve, reject) => {
		window.crmGoogleReady = () => resolve(google.maps);
		const script = document.createElement("script");
		script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=crmGoogleReady&v=weekly&language=pt-BR&region=BR`;
		script.async = true;
		script.onerror = () => {
			carregamento = null;
			reject(new Error("Não foi possível carregar o Google Maps."));
		};
		document.head.appendChild(script);
	});
	return carregamento;
}
function enquadrar(mapa: google.maps.Map | null, itens: Imovel[]) {
	if (!mapa || !itens.length) return;
	const limites = new google.maps.LatLngBounds();
	itens.forEach((item) =>
		limites.extend({ lat: Number(item.latitude), lng: Number(item.longitude) }),
	);
	if (limites.getNorthEast().equals(limites.getSouthWest())) {
		mapa.setCenter(limites.getCenter());
		mapa.setZoom(16);
	} else mapa.fitBounds(limites, 45);
}

/**
 * Catalog map: loads every point matching the filters, groups them by zoom and reports the visible bounds.
 *
 * @param props - Component props.
 * @param props.mapsKey - Google Maps key.
 * @param props.filtros - Query string of the catalog filters.
 * @param props.onBounds - Receives the visible bounds, or null when the map shows everything.
 * @param props.restrito - Whether the list is restricted to the visible area.
 * @param props.visaoGeral - Changing it re-frames the whole collection.
 * @param props.endpoint - API list the points come from.
 * @param props.destino - Path of the file a point links to.
 *
 * @returns The rendered element.
 */
export default function MapaImoveis({
	mapsKey,
	filtros,
	onBounds,
	restrito,
	visaoGeral = 0,
	onHistorico,
	endpoint = "/api/imoveis",
	destino = "/imovel",
	areaSelecionada = null,
	onArea,
	exibirAtuais = false,
	onAtuais,
	permitirAreas = true,
}: {
	mapsKey: string;
	filtros: string;
	onBounds: (limites: LimitesMapa | null) => void;
	restrito: boolean;
	visaoGeral?: number;
	onHistorico?: (local: string) => void;
	endpoint?: string;
	destino?: string;
	areaSelecionada?: FichaArea | null;
	onArea?: (area: FichaArea | null) => void;
	exibirAtuais?: boolean;
	onAtuais?: (exibir: boolean) => void;
	permitirAreas?: boolean;
}) {
	const [ferramenta, definirFerramenta] = useState<HTMLSpanElement | null>(null),
		[camada, definirCamada] = useState<HTMLSpanElement | null>(null),
		[tipoMapa, trocarMapa] = useState("satellite");
	const painel = useRef<HTMLDivElement>(null);
	const acervo = useRef<Imovel[]>([]),
		enquadrado = useRef(false),
		pedidoGeral = useRef(visaoGeral);
	const container = useRef<HTMLDivElement>(null),
		map = useRef<google.maps.Map | null>(null),
		callback = useRef(onBounds),
		pontos = useRef(0),
		[quantidade, setQuantidade] = useState<number | null>(null),
		[mapaPronto, guardarMapa] = useState<google.maps.Map | null>(null),
		[erro, setErro] = useState("");
	useEffect(() => {
		callback.current = onBounds;
	}, [onBounds]);
	useEffect(() => {
		pedidoGeral.current = visaoGeral;
		if (visaoGeral) {
			callback.current(null);
			enquadrar(map.current, acervo.current);
		}
	}, [visaoGeral]);
	useEffect(() => {
		if (!mapsKey) return;
		let disposed = false,
			listener: google.maps.MapsEventListener | undefined;
		const anterior = window.gm_authFailure;
		window.gm_authFailure = () => {
			setErro(
				"O Google Maps recusou a configuração. Verifique a chave, a API e as restrições de domínio.",
			);
			callback.current(null);
		};
		const iniciarMapa = async () => {
			try {
				const mapas = await carregarGoogle(mapsKey);
				const { Map } = await mapas.importLibrary("maps");
				if (disposed || !container.current) return;
				map.current = new Map(container.current, {
					center: { lat: -7.08, lng: -34.85 },
					zoom: 11,
					mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID",
					mapTypeControl: false,
					mapTypeId: "satellite",
					// Shown until the tiles arrive; Google's own is a light grey, a flash in the dark theme.
					backgroundColor: getComputedStyle(container.current).backgroundColor,
					cameraControl: false,
					mapTypeControlOptions: { mapTypeIds: ["roadmap", "satellite", "hybrid", "terrain"] },
					streetViewControl: false,
					fullscreenControl: false,
				});
				listener = map.current.addListener("idle", () => {
					const limites = map.current?.getBounds()?.toJSON();
					if (limites && pontos.current > 0) callback.current(limites);
				});
				guardarMapa(map.current);
			} catch (erro) {
				if (!disposed) setErro(mensagemDeErro(erro));
			}
		};
		void iniciarMapa();
		return () => {
			disposed = true;
			listener?.remove();
			window.gm_authFailure = anterior;
		};
	}, [mapsKey]);
	useEffect(() => {
		const mapa = mapaPronto;
		if (!mapa) return;
		pontos.current = 0;
		callback.current(null);
		const abort = new AbortController();
		const markers: google.maps.marker.AdvancedMarkerElement[] = [];
		const imoveis: Imovel[] = [];
		let idle: google.maps.MapsEventListener | undefined,
			area: google.maps.Polygon | undefined,
			info: google.maps.InfoWindow | undefined;
		// Fecha a janela ao tocar fora dela (inclusive no mapa e nos controles) ou com Escape.
		const pararFechamento = fecharAoInteragirFora(
			document,
			() => info?.getContent(),
			() => info?.close(),
		);
		const limpar = () => {
			markers.splice(0).forEach((marcador) => (marcador.map = null));
			area?.setMap(null);
			info?.close();
		};
		void (async () => {
			try {
				const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
				const parametros = new URLSearchParams(filtros);
				["north", "south", "east", "west"].forEach((direcao) => parametros.delete(direcao));
				parametros.set("localizacao", "com");
				parametros.set("limit", "100");
				imoveis.push(
					...(
						await carregarAcervo(endpoint, parametros.toString(), abort.signal, exibirAtuais)
					).filter(
						(item) =>
							item.latitude != null &&
							item.longitude != null &&
							(!areaSelecionada || dentroArea(areaSelecionada, item)),
					),
				);
				if (onHistorico) {
					const recentes = [
						...recentesPorLocal(
							imoveis.filter((item) => !("registro_atual" in item && item.registro_atual)),
						),
						...imoveis.filter((item) => "registro_atual" in item && item.registro_atual),
					];
					imoveis.length = 0;
					for (const item of recentes) imoveis.push(item);
				}
				if (!abort.signal.aborted) {
					const { Polygon, InfoWindow } = await google.maps.importLibrary("maps");
					abort.signal.throwIfAborted();
					const desenhar = () => {
						limpar();
						for (const grupo of agruparPontos(imoveis, mapa.getZoom() || 7)) {
							const varios = grupo.itens.length > 1;
							const elemento = document.createElement(varios ? "button" : "a");
							elemento.className =
								varios ?
									`crm-map-cluster ${grupo.itens.length >= 10 ? "large" : ""}`
								:	"crm-map-pin";
							if (varios) {
								elemento.setAttribute("type", "button");
								elemento.textContent = String(grupo.itens.length);
							} else {
								elemento.setAttribute(
									"href",
									`${"registro_atual" in grupo.itens[0] && grupo.itens[0].registro_atual ? "/imovel" : destino}/${grupo.itens[0].id}`,
								);
								elemento.appendChild(document.createElement("span"));
							}
							const titulo =
								varios ?
									`${grupo.itens.length} imóveis nesta área`
								:	grupo.itens[0].titulo || "Ver imóvel";
							elemento.setAttribute("aria-label", titulo);
							elemento.title = titulo;
							const marcador = new AdvancedMarkerElement({
								map: mapa,
								position: { lat: grupo.lat, lng: grupo.lng },
								content: elemento,
								title: titulo,
								zIndex: varios ? 100 + grupo.itens.length : 1,
							});
							markers.push(marcador);
							const mostrar = () => {
								info?.close();
								const lista = document.createElement("div");
								lista.className = "crm-map-cluster-list";
								const cabecalho = document.createElement("strong");
								cabecalho.textContent = titulo;
								lista.appendChild(cabecalho);
								for (const item of grupo.itens) {
									const link = document.createElement("a");
									link.href = `${"registro_atual" in item && item.registro_atual ? "/imovel" : destino}/${item.id}`;
									link.textContent = [
										item.titulo || item.tipo_imovel || "Imóvel",
										item.numero_apartamento ? `Apt. ${item.numero_apartamento}` : null,
										item.bairro,
									]
										.filter(Boolean)
										.join(" · ");
									if (onHistorico && !("registro_atual" in item && item.registro_atual))
										link.addEventListener("click", (evento) => {
											evento.preventDefault();
											onHistorico(chaveLocal(item));
										});
									lista.appendChild(link);
								}
								info = new InfoWindow({ content: lista, disableAutoPan: false });
								info.open({ map: mapa, anchor: marcador, shouldFocus: false });
							};
							if (!varios)
								elemento.addEventListener("click", (evento) => {
									evento.preventDefault();
									mostrar();
								});
							if (varios) {
								const destacar = () => {
									area?.setMap(null);
									area = new Polygon({
										map: mapa,
										paths: contornoGrupo(grupo.itens),
										strokeColor: "#2477bd",
										strokeWeight: 2,
										fillColor: "#479cde",
										fillOpacity: 0.17,
										clickable: false,
									});
								};
								const esconder = () => {
									area?.setMap(null);
								};
								elemento.addEventListener("mouseenter", destacar);
								elemento.addEventListener("focus", destacar);
								elemento.addEventListener("mouseleave", esconder);
								elemento.addEventListener("blur", esconder);
								elemento.addEventListener("click", () => {
									destacar();
									const mesmo = grupo.itens.every(
										(item) =>
											Math.abs(item.lat - grupo.lat) < 0.000001 &&
											Math.abs(item.lng - grupo.lng) < 0.000001,
									);
									if (mesmo || (mapa.getZoom() || 7) >= 19) {
										mostrar();
									} else {
										const limites = new google.maps.LatLngBounds();
										grupo.itens.forEach((item) => limites.extend({ lat: item.lat, lng: item.lng }));
										mapa.fitBounds(limites, 70);
									}
								});
							}
						}
					};
					acervo.current = imoveis;
					pontos.current = imoveis.length;
					setQuantidade(imoveis.length);
					desenhar();
					idle = mapa.addListener("idle", desenhar);
					if (!enquadrado.current && imoveis.length) {
						enquadrado.current = true;
						enquadrar(mapa, pedidoGeral.current ? imoveis : focoInicial(imoveis));
					}
					const limites = mapa.getBounds()?.toJSON();
					callback.current(imoveis.length && limites ? limites : null);
				}
			} catch (falha) {
				if (!(falha instanceof Error && falha.name === "AbortError"))
					setErro(mensagemDeErro(falha));
			}
		})();
		return () => {
			abort.abort();
			idle?.remove();
			pararFechamento();
			limpar();
		};
	}, [mapaPronto, filtros, endpoint, destino, onHistorico, areaSelecionada, exibirAtuais]);
	return (
		<div ref={painel} className="crm-mapa-integrado">
			<div ref={container} className="crm-map-canvas" />
			{mapaPronto && !restrito && (
				<>
					<div className="crm-ferramentas-mapa">
						{[
							["roadmap", "Mapa"],
							["satellite", "Satélite"],
						].map(([valor, rotulo]) => (
							<button
								key={valor}
								type="button"
								aria-pressed={tipoMapa === valor}
								onClick={() => {
									mapaPronto.setMapTypeId(valor);
									trocarMapa(valor);
								}}
							>
								{rotulo}
							</button>
						))}
						<span ref={definirFerramenta} />
						<span ref={definirCamada} />
						{onAtuais && (
							<button
								type="button"
								title="Exibir imóveis"
								aria-label="Exibir imóveis"
								aria-pressed={exibirAtuais}
								onClick={() => onAtuais(!exibirAtuais)}
							>
								<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
									<path
										d="m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7"
										fill="none"
										stroke="currentColor"
										strokeWidth="2"
									/>
								</svg>
							</button>
						)}
					</div>
					<button
						type="button"
						className="crm-mapa-tela-cheia"
						aria-label="Tela cheia"
						title="Tela cheia"
						onClick={() => {
							if (document.fullscreenElement) void document.exitFullscreen();
							else void painel.current?.requestFullscreen();
						}}
					>
						⛶
					</button>
					{permitirAreas && onArea && (
						<CamadaAreas
							mapa={mapaPronto}
							arquivo={endpoint === "/api/arquivo"}
							area={areaSelecionada}
							selecionar={onArea}
							ferramenta={camada}
						/>
					)}
					<VistaRua mapa={mapaPronto} ferramenta={ferramenta} />
				</>
			)}
			{(!mapsKey || erro) && (
				<div className="crm-map-unavailable">
					<span className="crm-map-symbol">⌖</span>
					<small>PARAÍBA · VISÃO DO ACERVO</small>
					<h2>
						{restrito ?
							"Localização restrita"
						: erro ?
							"Mapa indisponível"
						:	"Seu acervo no mapa"}
					</h2>
					<p>
						{restrito ?
							"O perfil Marketing não acessa a localização exata dos imóveis."
						:	erro ||
							"O Google Maps está preparado para ativação. A chave de acesso será configurada quando você decidir habilitar o serviço."
						}
					</p>
					<p className="crm-map-caption">
						Os imóveis continuam disponíveis na lista. Nenhum endereço foi estimado automaticamente.
					</p>
				</div>
			)}
			{quantidade === 0 && !areaSelecionada && (
				<div className="crm-map-empty-note" role="status">
					Nenhum imóvel deste filtro tem coordenadas.
				</div>
			)}
		</div>
	);
}
