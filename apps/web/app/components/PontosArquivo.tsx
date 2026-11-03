"use client";

import { useEffect } from "react";

import { lerPaginaCatalogo } from "@/lib/catalogo";

export default function PontosArquivo({ mapa }: { mapa: google.maps.Map }) {
	useEffect(() => {
		const abort = new AbortController(),
			marcas: google.maps.Marker[] = [];
		const info = new google.maps.InfoWindow();
		void (async () => {
			let pagina = 1,
				total = 1;
			const vistos = new Set<string>();
			do {
				const dados = await lerPaginaCatalogo(
					await fetch(
						"/api/arquivo?periodo=5anos&status=todos&limit=100&localizacao=com&page=" + pagina,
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
					const marker = new google.maps.Marker({
						map: mapa,
						position: { lat: Number(item.latitude), lng: Number(item.longitude) },
						title: item.titulo || "Negócio arquivado",
					});
					marcas.push(marker);
					marker.addListener("click", () => {
						const link = document.createElement("a");
						link.href = "/arquivo/" + item.id;
						link.textContent =
							(item.titulo || "Negócio arquivado") + " · " + (item.data_evento ?? "");
						info.setContent(link);
						info.open({ map: mapa, anchor: marker });
					});
				}
				pagina++;
			} while (pagina <= total);
		})().catch(() => {});
		return () => {
			abort.abort();
			info.close();
			marcas.forEach((m) => m.setMap(null));
		};
	}, [mapa]);
	return null;
}
