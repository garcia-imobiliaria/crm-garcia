"use client";

import { useEffect, useRef, useState } from "react";

export default function VistaRua({ mapa }: { mapa: google.maps.Map }) {
	const painel = useRef<HTMLDivElement>(null),
		vista = useRef<google.maps.StreetViewPanorama | null>(null),
		ocupada = useRef(false);
	const [aberta, abrir] = useState(false),
		[aviso, avisar] = useState("");
	useEffect(
		() => () => {
			vista.current?.setVisible(false);
			if (vista.current) google.maps.event.clearInstanceListeners(vista.current);
			vista.current = null;
		},
		[],
	);
	async function ver() {
		if (ocupada.current || !painel.current) return;
		const centro = mapa.getCenter();
		if (!centro) return;
		ocupada.current = true;
		avisar("");
		try {
			const lib = await google.maps.importLibrary("streetView");
			const servico = new lib.StreetViewService();
			const resposta = await servico.getPanorama({ location: centro, radius: 200 });
			const pano = resposta.data.location?.pano;
			if (!pano) {
				avisar("Sem cobertura de rua próxima ao centro do mapa.");
				return;
			}
			if (!vista.current) {
				const r = await fetch("/api/mapeamento/street-view", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: "{}",
				});
				if (!r.ok) {
					avisar(
						r.status === 429 ?
							"Limite mensal de 5.000 aberturas atingido."
						:	"Abertura indisponível.",
					);
					return;
				}
				if (!painel.current) return;
				vista.current = new lib.StreetViewPanorama(painel.current, {
					visible: false,
					enableCloseButton: false,
				});
			}
			abrir(true);
			vista.current.setPano(pano);
			vista.current.setVisible(true);
			requestAnimationFrame(() => {
				if (vista.current) google.maps.event.trigger(vista.current, "resize");
			});
		} catch {
			avisar("Sem panorama disponível próximo ao centro do mapa.");
		} finally {
			ocupada.current = false;
		}
	}
	return (
		<section>
			<button
				onClick={() => {
					if (aberta) {
						vista.current?.setVisible(false);
						abrir(false);
					} else void ver();
				}}
			>
				{aberta ? "Fechar vista da rua" : "Ver rua"}
			</button>
			<div
				ref={painel}
				style={{ height: aberta ? 400 : 0, overflow: "hidden" }}
				aria-label="Vista da rua"
			/>
			<p role="status">{aviso}</p>
		</section>
	);
}
