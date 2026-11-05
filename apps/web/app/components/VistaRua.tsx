"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const habilitado = process.env.NEXT_PUBLIC_STREET_VIEW_ENABLED === "true";
const avisoConfiguracao =
	"Street view indisponível: a ativação do faturamento do Google ficou para depois. O cadastro das áreas e dos pins continua disponível.";

function Boneco() {
	return (
		<svg width="22" height="25" viewBox="0 0 24 26" aria-hidden="true">
			<circle cx="12" cy="4" r="3" fill="currentColor" />
			<path
				d="m7 14 2-6h6l2 6m-7-3-1 13m5-13 1 13"
				fill="none"
				stroke="currentColor"
				strokeWidth="3"
				strokeLinecap="round"
			/>
		</svg>
	);
}

/** Draggable Street View control with one viewer and monthly quota reservation. */
export default function VistaRua({
	mapa,
	ferramenta,
}: {
	mapa: google.maps.Map;
	ferramenta: HTMLSpanElement | null;
}) {
	const painel = useRef<HTMLDivElement>(null),
		vista = useRef<google.maps.StreetViewPanorama | null>(null),
		ocupada = useRef(false),
		ativo = useRef(true);
	const projecao = useRef<google.maps.OverlayView | null>(null),
		arrastando = useRef(false),
		deslocado = useRef(false),
		origem = useRef({ x: 0, y: 0 });
	const [aberta, abrir] = useState(false),
		[aviso, avisar] = useState(""),
		[escolhendo, escolher] = useState(false),
		[cursor, mover] = useState<{ x: number; y: number } | null>(null);
	useEffect(() => {
		ativo.current = true;
		const camada = new google.maps.OverlayView();
		camada.onAdd = () => {
			/* Projection-only overlay: no DOM to add or remove. */
		};
		camada.draw = () => {
			/* Projection-only overlay: no DOM to add or remove. */
		};
		camada.onRemove = () => {
			/* Projection-only overlay: no DOM to add or remove. */
		};
		camada.setMap(mapa);
		projecao.current = camada;
		return () => {
			ativo.current = false;
			camada.setMap(null);
			projecao.current = null;
			vista.current?.setVisible(false);
			if (vista.current) google.maps.event.clearInstanceListeners(vista.current);
			vista.current = null;
		};
	}, [mapa]);
	useEffect(() => {
		if (!escolhendo) return;
		let cobertura: google.maps.StreetViewCoverageLayer | undefined,
			cancelado = false;
		async function cobrir() {
			if (!habilitado) return;
			const biblioteca = await google.maps.importLibrary("streetView");
			if (!cancelado) {
				cobertura = new biblioteca.StreetViewCoverageLayer();
				cobertura.setMap(mapa);
			}
		}
		void cobrir();
		const clique = mapa.addListener("click", (evento: google.maps.MapMouseEvent) => {
			if (evento.latLng) {
				escolher(false);
				void ver(evento.latLng);
			}
		});
		const cancelar = mapa.addListener("rightclick", () => escolher(false));
		return () => {
			cancelado = true;
			cobertura?.setMap(null);
			clique.remove();
			cancelar.remove();
		};
	}, [escolhendo, mapa]);
	function continuaAtivo() {
		return ativo.current;
	}
	function painelAtual() {
		return painel.current;
	}
	async function ver(local: google.maps.LatLng) {
		if (!habilitado) {
			avisar(avisoConfiguracao);
			return;
		}
		if (ocupada.current || !painel.current) return;
		ocupada.current = true;
		avisar("");
		try {
			const biblioteca = await google.maps.importLibrary("streetView");
			const resposta = await new biblioteca.StreetViewService().getPanorama({
				location: local,
				radius: 100,
			});
			const panorama = resposta.data.location?.pano;
			if (!continuaAtivo()) return;
			if (!panorama) {
				avisar("Sem cobertura de Street view neste ponto.");
				return;
			}
			if (!vista.current) {
				const reserva = await fetch("/api/mapeamento/street-view", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: "{}",
				});
				if (!ativo.current) return;
				if (!reserva.ok) {
					avisar(
						reserva.status === 429 ?
							"Limite mensal de 5.000 aberturas atingido."
						:	"Street view indisponível no momento.",
					);
					return;
				}
				const container = painelAtual();
				if (!container) return;
				vista.current = new biblioteca.StreetViewPanorama(container, {
					visible: false,
					enableCloseButton: false,
					fullscreenControl: false,
					zoomControl: false,
					panControl: false,
					motionTracking: false,
					motionTrackingControl: false,
					linksControl: true,
				});
			}
			abrir(true);
			vista.current.setPano(panorama);
			vista.current.setVisible(true);
			requestAnimationFrame(() => {
				if (vista.current) google.maps.event.trigger(vista.current, "resize");
			});
		} catch {
			if (ativo.current)
				avisar(
					"Não foi possível abrir o Street view neste ponto. Confira a cobertura e a configuração do Google.",
				);
		} finally {
			ocupada.current = false;
		}
	}
	function fechar() {
		vista.current?.setVisible(false);
		abrir(false);
		escolher(false);
	}
	function soltar(evento: React.PointerEvent<HTMLButtonElement>) {
		if (!arrastando.current) return;
		arrastando.current = false;
		mover(null);
		escolher(false);
		const limites = mapa.getDiv().getBoundingClientRect();
		if (!deslocado.current) return;
		if (
			evento.clientX < limites.left ||
			evento.clientX > limites.right ||
			evento.clientY < limites.top ||
			evento.clientY > limites.bottom
		)
			return;
		const local = projecao.current
			?.getProjection()
			.fromContainerPixelToLatLng(
				new google.maps.Point(evento.clientX - limites.left, evento.clientY - limites.top),
			);
		if (local) void ver(local);
	}
	return (
		<section className="crm-rua-embutida">
			{ferramenta &&
				createPortal(
					<button
						type="button"
						className="crm-pegman"
						title={aberta ? "Voltar ao mapa" : "Street view — arraste para uma rua"}
						aria-label={aberta ? "Voltar ao mapa" : "Street view"}
						aria-pressed={escolhendo || aberta}
						onPointerDown={(evento) => {
							if (aberta || evento.button !== 0) return;
							arrastando.current = true;
							deslocado.current = false;
							origem.current = { x: evento.clientX, y: evento.clientY };
							evento.currentTarget.setPointerCapture(evento.pointerId);
							escolher(true);
							avisar("");
						}}
						onPointerMove={(evento) => {
							if (!arrastando.current) return;
							if (
								Math.hypot(evento.clientX - origem.current.x, evento.clientY - origem.current.y) > 4
							) {
								deslocado.current = true;
								mover({ x: evento.clientX, y: evento.clientY });
							}
						}}
						onPointerUp={soltar}
						onPointerCancel={() => {
							arrastando.current = false;
							mover(null);
							escolher(false);
						}}
						onClick={() => {
							if (deslocado.current) {
								deslocado.current = false;
								return;
							}
							if (aberta) fechar();
							else {
								escolher(!escolhendo);
								avisar(habilitado ? "Selecione uma rua no mapa." : avisoConfiguracao);
							}
						}}
					>
						<Boneco />
					</button>,
					ferramenta,
				)}
			{cursor && (
				<span className="crm-pegman-arrastando" style={{ left: cursor.x, top: cursor.y }}>
					<Boneco />
				</span>
			)}
			<div
				ref={painel}
				className="crm-panorama"
				style={{ visibility: aberta ? "visible" : "hidden" }}
				aria-label="Street view"
			/>
			{aviso && (
				<div className="crm-rua-aviso" role="status">
					<span>{aviso}</span>
					<button type="button" aria-label="Fechar aviso do Street view" onClick={() => avisar("")}>
						×
					</button>
				</div>
			)}
		</section>
	);
}
