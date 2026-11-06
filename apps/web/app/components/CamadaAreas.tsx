"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { pontaNorte } from "@/lib/apresentacao-area";
import { conteudoArea } from "@/lib/balao-area";
import { etiquetasArea } from "@/lib/etiquetas-area";
import { listaMapeamento } from "@/lib/mapeamento-client";

import type { FichaArea } from "@crm/shared";

/** Camada somente de consulta: Arquivo mostra negociadas; Imóveis mostra disponíveis. */
export default function CamadaAreas({
	mapa,
	arquivo,
	area,
	selecionar,
	ferramenta,
}: {
	mapa: google.maps.Map;
	arquivo: boolean;
	area: FichaArea | null;
	selecionar: (area: FichaArea | null) => void;
	ferramenta: HTMLSpanElement | null;
}) {
	const [visivel, alternar] = useState(!arquivo),
		[erro, avisar] = useState("");
	useEffect(() => {
		if (!visivel && !arquivo) return;
		const abort = new AbortController(),
			poligonos: google.maps.Polygon[] = [];
		async function carregar() {
			try {
				const resposta = await fetch("/api/mapeamento", { signal: abort.signal });
				if (!resposta.ok) throw new Error("Áreas indisponíveis.");
				const lista = listaMapeamento.parse(await resposta.json()).dados;
				abort.signal.throwIfAborted();
				for (const item of lista.filter((item) =>
					arquivo ? Boolean(item.negociada) || visivel : !item.negociada && visivel,
				)) {
					const poligono = new google.maps.Polygon({
						map: mapa,
						paths: item.pontos.map(([lng, lat]) => ({ lng, lat })),
						strokeColor: item.ficha?.linha ?? item.cor,
						fillColor: item.cor,
						fillOpacity: item.opacidade / 100,
					});
					poligono.addListener("click", () => selecionar(item));
					poligonos.push(poligono);
				}
			} catch (falha) {
				if (!abort.signal.aborted) avisar(String(falha));
			}
		}
		void carregar();
		return () => {
			abort.abort();
			for (const poligono of poligonos) {
				google.maps.event.clearInstanceListeners(poligono);
				poligono.setMap(null);
			}
		};
	}, [mapa, arquivo, visivel, selecionar]);
	useEffect(() => {
		if (!area || (!visivel && !(arquivo && area.negociada))) return;
		const info = new google.maps.InfoWindow({
			headerDisabled: true,
			disableAutoPan: false,
			maxWidth: 280,
		});
		let aberto = true;
		info.setContent(
			conteudoArea(area, () => {
				info.close();
				aberto = false;
			}),
		);
		info.setPosition(pontaNorte(area.pontos));
		info.open({ map: mapa });
		let medidas = etiquetasArea(mapa, area);
		const zoom = mapa.addListener("zoom_changed", () => {
			medidas.forEach((item) => item.setMap(null));
			medidas = etiquetasArea(mapa, area);
		});
		const fora = mapa.addListener("click", () => {
			if (aberto) {
				info.close();
				aberto = false;
			} else selecionar(null);
		});
		return () => {
			info.close();
			zoom.remove();
			fora.remove();
			medidas.forEach((item) => item.setMap(null));
		};
	}, [area, mapa, visivel, selecionar, arquivo]);
	return (
		<>
			{ferramenta &&
				createPortal(
					<button
						type="button"
						title="Exibir mapeamento"
						aria-label="Exibir mapeamento"
						aria-pressed={visivel}
						onClick={() => {
							alternar(!visivel);
							if (!area?.negociada) selecionar(null);
						}}
					>
						<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
							<path
								d="m3 5 7-2 11 5-4 13-13-3Z"
								fill="none"
								stroke="currentColor"
								strokeWidth="2"
							/>
						</svg>
					</button>,
					ferramenta,
				)}
			{area && (
				<div className="crm-area-link-mapa">
					Para mais informações, abra o Mapeamento.{" "}
					<a href={`/mapeamento?area=${area.id}`}>Abrir área ↗</a>
				</div>
			)}
			{erro && !area && (
				<p role="status" className="crm-area-link-mapa">
					{erro}
				</p>
			)}
		</>
	);
}
