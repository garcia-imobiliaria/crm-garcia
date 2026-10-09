"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { carregarGoogle } from "@/app/components/MapaImoveis";
export default function MapaRegioes({ regioes = [], filtros = "", detalhe = false }) {
	const container = useRef(null),
		mapRef = useRef(null),
		boundsRef = useRef(null),
		[erro, setErro] = useState("");
	const router = useRouter();
	function visaoGeral() {
		if (mapRef.current && boundsRef.current) mapRef.current.fitBounds(boundsRef.current, 40);
		const p = new URLSearchParams(filtros);
		if (p.has("regiao")) {
			p.delete("regiao");
			p.delete("page");
			router.replace("/site?" + p + "#imoveis");
		}
	}
	useEffect(() => {
		if (!regioes.length) return;
		let disposed = false,
			mapa;
		const objetos = [];
		const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
		if (!key) return;
		carregarGoogle(key)
			.then(async (g) => {
				const { Map, Circle } = await g.importLibrary("maps");
				if (disposed) return;
				mapa = new Map(container.current, {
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
					bounds.union(circulo.getBounds());
					if (!detalhe) {
						const selecionar = () => {
							const p = new URLSearchParams(filtros);
							p.set("regiao", r.codigo);
							p.delete("page");
							router.push("/site?" + p + "#imoveis");
						};
						circulo.addListener("click", selecionar);
						const overlay = new g.OverlayView();
						overlay.onAdd = function () {
							this.el = document.createElement("button");
							this.el.className = "g-region-count";
							this.el.textContent = String(r.quantidade);
							this.el.title = `${r.quantidade} imóveis · ${r.bairros.join(", ")}`;
							this.el.setAttribute("aria-label", this.el.title);
							this.el.addEventListener("click", selecionar);
							this.getPanes().overlayMouseTarget.appendChild(this.el);
							g.OverlayView.preventMapHitsAndGesturesFrom(this.el);
						};
						overlay.draw = function () {
							const p = this.getProjection().fromLatLngToDivPixel(new g.LatLng(centro));
							this.el.style.left = p.x + "px";
							this.el.style.top = p.y + "px";
						};
						overlay.onRemove = function () {
							this.el?.remove();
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
			if (mapa) window.google.maps.event.clearInstanceListeners(mapa);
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
