"use client";

import { useEffect } from "react";

import { lerPaginaCatalogo } from "@/lib/catalogo";

/** Marca no mapa os negócios arquivados dos últimos cinco anos, um por imóvel. */
export default function PontosArquivo({ mapa }: { mapa: google.maps.Map }) {
	useEffect(() => {
		const abort = new AbortController(),
			marcas: google.maps.marker.AdvancedMarkerElement[] = [];
		const info = new google.maps.InfoWindow();
		async function marcar() {
			const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
			let pagina = 1;
			let total: number;
			const vistos = new Set<string>();
			do {
				const dados = await lerPaginaCatalogo(
					await fetch(
						`/api/arquivo?periodo=5anos&status=todos&limit=100&localizacao=com&page=${pagina}`,
						{ signal: abort.signal },
					),
					"Falha ao carregar Arquivo",
				);
				abort.signal.throwIfAborted();
				total = dados.total_paginas;
				for (const item of dados.dados) {
					const chave = String(item.imovel_id ?? item.id);
					if (vistos.has(chave) || item.latitude == null || item.longitude == null) continue;
					vistos.add(chave);
					const titulo = item.titulo || "Negócio arquivado";
					const marcador = new AdvancedMarkerElement({
						map: mapa,
						position: { lat: Number(item.latitude), lng: Number(item.longitude) },
						title: titulo,
						gmpClickable: true,
					});
					marcas.push(marcador);
					marcador.addEventListener("gmp-click", () => {
						const link = document.createElement("a");
						link.href = `/arquivo/${item.id}`;
						link.textContent = `${titulo} · ${item.data_evento ?? ""}`;
						info.setContent(link);
						info.open({ map: mapa, anchor: marcador });
					});
				}
				pagina++;
			} while (pagina <= total);
		}
		async function marcarSemFalhar() {
			try {
				await marcar();
			} catch {
				// Os pontos do Arquivo são complementares: sem eles, o mapa continua utilizável.
			}
		}
		void marcarSemFalhar();
		return () => {
			abort.abort();
			info.close();
			for (const marcador of marcas) marcador.map = null;
		};
	}, [mapa]);
	return null;
}
