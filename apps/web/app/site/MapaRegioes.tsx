"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { carregarGoogle } from "@/app/components/MapaImoveis";

import type { RegiaoVitrine } from "@/lib/tipos";

/**
 * Map of approximate regions: a circle per region that filters the list, or the single region of a property.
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
		[erro, setErro] = useState("");
	const router = useRouter();
	function visaoGeral() {
		if (mapRef.current && boundsRef.current) mapRef.current.fitBounds(boundsRef.current, 40);
		const p = new URLSearchParams(filtros);
		if (p.has("regiao")) {
			p.delete("regiao");
			p.delete("page");
			router.replace(`/site?${p.toString()}#imoveis`);
		}
	}
	useEffect(() => {
		if (!regioes.length) return;
		let disposed = false,
			mapa: google.maps.Map | undefined;
		const objetos: { setMap(mapa: google.maps.Map | null): void }[] = [];
		const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
		if (!key) return;
		carregarGoogle(key)
			.then(async (g) => {
				const { Map, Circle } = await g.importLibrary("maps");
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
				const bounds = new g.LatLngBounds();
				for (const r of regioes) {
					const centro = { lat: r.lat, lng: r.lng };
					bounds.extend(centro);
					const circulo = new Circle({
						map: mapa,
						center: centro,
						radius: r.raio,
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
							const p = new URLSearchParams(filtros);
							p.set("regiao", r.codigo);
							p.delete("page");
							router.push(`/site?${p.toString()}#imoveis`);
						};
						circulo.addListener("click", selecionar);
						const overlay = new g.OverlayView();
						let el: HTMLButtonElement | undefined;
						overlay.onAdd = function () {
							el = document.createElement("button");
							el.className = "g-region-count";
							el.textContent = String(r.quantidade);
							el.title = `${r.quantidade} imóveis · ${(r.bairros ?? []).join(", ")}`;
							el.setAttribute("aria-label", el.title);
							el.addEventListener("click", selecionar);
							this.getPanes()?.overlayMouseTarget.appendChild(el);
							g.OverlayView.preventMapHitsAndGesturesFrom(el);
						};
						overlay.draw = function () {
							const p = this.getProjection().fromLatLngToDivPixel(new g.LatLng(centro));
							if (!p || !el) return;
							el.style.left = `${p.x}px`;
							el.style.top = `${p.y}px`;
						};
						overlay.onRemove = function () {
							el?.remove();
						};
						overlay.setMap(mapa);
						objetos.push(overlay);
					}
				}
				boundsRef.current = bounds;
				mapa.fitBounds(bounds, 40);
			})
			.catch(() => {
				if (!disposed)
					setErro("Não foi possível carregar o mapa. Os imóveis continuam disponíveis na lista.");
			});
		return () => {
			disposed = true;
			objetos.forEach((o) => o.setMap(null));
			if (mapa) google.maps.event.clearInstanceListeners(mapa);
			mapRef.current = null;
			boundsRef.current = null;
		};
	}, [regioes, filtros, detalhe, router]);
	if (!regioes.length)
		return (
			<div className="g-map-empty">
				A região deste {detalhe ? "imóvel" : "resultado"} ainda não está disponível no mapa.
			</div>
		);
	return (
		<section className="g-region-map" aria-label="Mapa de localização aproximada">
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
