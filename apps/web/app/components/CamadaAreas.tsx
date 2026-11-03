"use client";

import { useEffect, useState } from "react";

import { fichaArea } from "@crm/shared";

import type { FichaArea } from "@crm/shared";

export default function CamadaAreas({ mapa }: { mapa: google.maps.Map }) {
	const [visivel, alternar] = useState(true),
		[area, selecionar] = useState<FichaArea | null>(null),
		[erro, avisar] = useState(""),
		[links, vinculos] = useState<{ id: string; nome: string }[]>([]);
	useEffect(() => {
		if (!visivel) return;
		const abort = new AbortController();
		const poligonos: google.maps.Polygon[] = [];
		fetch("/api/mapeamento", { signal: abort.signal })
			.then(async (r) => {
				if (!r.ok) throw Error("Áreas indisponíveis.");
				const lista = fichaArea.array().parse((await r.json()).dados);
				abort.signal.throwIfAborted();
				for (const item of lista) {
					const poly = new google.maps.Polygon({
						map: mapa,
						paths: item.pontos.map(([lng, lat]) => ({ lat, lng })),
						strokeColor: item.ficha?.linha??item.cor,
						fillColor: item.cor,
						fillOpacity: item.opacidade / 100,
					});
					poly.addListener("click", () => selecionar(item));
					poligonos.push(poly);
				}
			})
			.catch((e) => {
				if (!abort.signal.aborted) avisar(String(e));
			});
		return () => {
			abort.abort();
			poligonos.forEach((p) => {
				google.maps.event.clearInstanceListeners(p);
				p.setMap(null);
			});
		};
	}, [visivel, mapa]);
	useEffect(() => {
		vinculos([]);
		if (!area) return;
		const abort = new AbortController();
		fetch("/api/mapeamento/" + area.id + "/imoveis", { signal: abort.signal })
			.then(async (r) => {
				if (!r.ok) throw Error("Vínculos indisponíveis.");
				const json = await r.json();
				abort.signal.throwIfAborted();
				vinculos(json.dados.filter((x: { vinculado: boolean }) => x.vinculado));
			})
			.catch((e) => {
				if (!abort.signal.aborted) avisar(String(e));
			});
		return () => abort.abort();
	}, [area]);
	return (
		<div
			style={{
				position: "absolute",
				left: 10,
				bottom: 26,
				zIndex: 2,
				background: "white",
				padding: 8,
			}}
		>
			<label>
				<input
					type="checkbox"
					checked={visivel}
					onChange={(e) => {
						alternar(e.target.checked);
						selecionar(null);
					}}
				/>{" "}
				Mostrar mapeamento
			</label>
			{area && (
				<div>
					<strong>{area.nome}</strong>
					{links.map((x) => (
						<p key={x.id}>
							<a href={"/imovel/" + x.id}>{x.nome}</a>
						</p>
					))}
					<button onClick={() => selecionar(null)}>Fechar resumo</button>
				</div>
			)}
			{erro && <small>{erro}</small>}
		</div>
	);
}
