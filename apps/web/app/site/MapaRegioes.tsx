"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { carregarGoogle } from "@/app/components/MapaImoveis";

import type { RegiaoVitrine } from "@/lib/tipos";

/** Phones, as in `vitrine.css`: the map waits for a tap. */
const CELULAR = "(max-width: 650px)";

/**
 * Follows the width of the screen.
 *
 * @param aoMudar - Called when it crosses the limit.
 *
 * @returns Stops following.
 */
function acompanharTela(aoMudar: () => void) {
	const tela = window.matchMedia(CELULAR);
	tela.addEventListener("change", aoMudar);
	return () => {
		tela.removeEventListener("change", aoMudar);
	};
}

/**
 * Map of approximate regions: a circle per region that filters the list, or the single region of a
 * property. On phones Google Maps is called only after "Ver no mapa".
 *
 * @param props - Component props.
 * @param props.regioes - Regions to draw.
 * @param props.filtros - Current query string, kept when a region is chosen.
 * @param props.detalhe - Whether it shows one property's region.
 *
 * @returns The rendered element.
 */
export default function MapaRegioes({
	regioes = [],
	filtros = "",
	detalhe = false,
}: {
	regioes?: RegiaoVitrine[];
	filtros?: string;
	detalhe?: boolean;
}) {
	const container = useRef<HTMLDivElement>(null),
		mapRef = useRef<google.maps.Map | null>(null),
		boundsRef = useRef<google.maps.LatLngBounds | null>(null),
		[erro, setErro] = useState(""),
		[pedido, setPedido] = useState(false);
	// No servidor ainda não se sabe a largura: vale a do celular, que não chama o Google.
	const celular = useSyncExternalStore(
		acompanharTela,
		() => window.matchMedia(CELULAR).matches,
		() => true,
	);
	const aberto = pedido || !celular;
	const router = useRouter();
	function visaoGeral() {
		if (mapRef.current && boundsRef.current) mapRef.current.fitBounds(boundsRef.current, 40);
		const parametros = new URLSearchParams(filtros);
		if (parametros.has("regiao")) {
			parametros.delete("regiao");
			parametros.delete("page");
			router.replace(`/site?${parametros.toString()}#imoveis`);
		}
	}
	useEffect(() => {
		if (!regioes.length || !aberto) return;
		let disposed = false,
			mapa: google.maps.Map | undefined;
		const objetos: { setMap(mapa: google.maps.Map | null): void }[] = [];
		const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
		if (!key) return;
		const iniciarMapa = async () => {
			try {
				const mapas = await carregarGoogle(key);
				const { Map, Circle } = await mapas.importLibrary("maps");
				if (disposed) return;
				mapa = new Map(container.current as HTMLElement, {
					center: { lat: regioes[0].lat, lng: regioes[0].lng },
					zoom: 13,
					mapTypeId: "roadmap",
					mapTypeControl: false,
					streetViewControl: false,
					fullscreenControl: false,
					gestureHandling: "cooperative",
					maxZoom: 15,
					styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }],
				});
				mapRef.current = mapa;
				const bounds = new mapas.LatLngBounds();
				for (const regiao of regioes) {
					const centro = { lat: regiao.lat, lng: regiao.lng };
					bounds.extend(centro);
					const circulo = new Circle({
						map: mapa,
						center: centro,
						radius: regiao.raio,
						fillColor: "#3cac34",
						fillOpacity: 0.16,
						strokeColor: "#31892b",
						strokeWeight: 2,
						clickable: !detalhe,
					});
					objetos.push(circulo);
					{
						const limites = circulo.getBounds();
						if (limites) bounds.union(limites);
					}
					if (!detalhe) {
						const selecionar = () => {
							const parametros = new URLSearchParams(filtros);
							parametros.set("regiao", regiao.codigo);
							parametros.delete("page");
							router.push(`/site?${parametros.toString()}#imoveis`);
						};
						circulo.addListener("click", selecionar);
						const overlay = new mapas.OverlayView();
						let botao: HTMLButtonElement | undefined;
						overlay.onAdd = function () {
							botao = document.createElement("button");
							botao.className = "g-region-count";
							botao.textContent = String(regiao.quantidade);
							botao.title = `${regiao.quantidade} imóveis · ${(regiao.bairros ?? []).join(", ")}`;
							botao.setAttribute("aria-label", botao.title);
							botao.addEventListener("click", selecionar);
							this.getPanes()?.overlayMouseTarget.appendChild(botao);
							mapas.OverlayView.preventMapHitsAndGesturesFrom(botao);
						};
						overlay.draw = function () {
							const pixel = this.getProjection().fromLatLngToDivPixel(new mapas.LatLng(centro));
							if (!pixel || !botao) return;
							botao.style.left = `${pixel.x}px`;
							botao.style.top = `${pixel.y}px`;
						};
						overlay.onRemove = function () {
							botao?.remove();
						};
						overlay.setMap(mapa);
						objetos.push(overlay);
					}
				}
				boundsRef.current = bounds;
				mapa.fitBounds(bounds, 40);
			} catch {
				if (!disposed)
					setErro("Não foi possível carregar o mapa. Os imóveis continuam disponíveis na lista.");
			}
		};
		void iniciarMapa();
		return () => {
			disposed = true;
			objetos.forEach((objeto) => objeto.setMap(null));
			if (mapa) google.maps.event.clearInstanceListeners(mapa);
			mapRef.current = null;
			boundsRef.current = null;
		};
	}, [regioes, filtros, detalhe, router, aberto]);
	if (!regioes.length)
		return (
			<div className="g-map-empty">
				A região deste {detalhe ? "imóvel" : "resultado"} ainda não está disponível no mapa.
			</div>
		);
	return (
		<section
			className="g-region-map"
			aria-label="Mapa de localização aproximada"
			data-fechado={!pedido || undefined}
		>
			{!pedido && (
				<button
					className="g-map-open"
					type="button"
					onClick={() => {
						setPedido(true);
					}}
				>
					Ver no mapa
				</button>
			)}
			<div className="g-region-canvas" ref={container} />
			{!detalhe && (
				<button className="g-map-overview" type="button" onClick={visaoGeral}>
					Visão geral
				</button>
			)}
			{(!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || erro) && (
				<p role="status" className="g-map-start">
					{erro || "Mapa aguardando configuração. Consulte nossa equipe sobre a região."}
				</p>
			)}
		</section>
	);
}
