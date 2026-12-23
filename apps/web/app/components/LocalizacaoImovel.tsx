"use client";

import { useEffect, useRef, useState } from "react";

import { carregarGoogle } from "./MapaImoveis";

import type { Coordenada } from "@/lib/tipos";

import type { PontoEndereco } from "./tipos";

/**
 * Map with the property's point; in edit mode a click or drag sets the point.
 *
 * @param props - Component props.
 * @param props.imovel - Address and coordinate fields.
 * @param props.editar - Whether the point can be changed.
 * @param props.onChange - Receives the new point.
 *
 * @returns The rendered element.
 */
export default function LocalizacaoImovel({
	imovel,
	editar = false,
	onChange,
}: {
	imovel: PontoEndereco;
	editar?: boolean;
	onChange?: (ponto: Coordenada) => void;
}) {
	const host = useRef<HTMLDivElement>(null),
		callback = useRef(onChange),
		[erro, setErro] = useState(""),
		[copiado, setCopiado] = useState(false);
	useEffect(() => {
		callback.current = onChange;
	}, [onChange]);
	const lat = imovel.latitude,
		lng = imovel.longitude,
		temPonto =
			lat !== null &&
			lat !== undefined &&
			lat !== "" &&
			lng !== null &&
			lng !== undefined &&
			lng !== "";
	const chave = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
	const texto = [
		imovel.logradouro,
		imovel.numero,
		imovel.numero_apartamento ? `apt ${imovel.numero_apartamento}` : imovel.complemento,
		imovel.nome_condominio,
		imovel.bairro,
		imovel.cidade,
		imovel.estado,
		imovel.cep,
	]
		.filter(Boolean)
		.join(", ");
	useEffect(() => {
		const elemento = host.current;
		if (!chave || !elemento) return;
		let cancelado = false,
			mapa: google.maps.Map | undefined,
			marcador: google.maps.marker.AdvancedMarkerElement | undefined;
		const listeners: google.maps.MapsEventListener[] = [];
		const iniciarMapa = async () => {
			try {
				await carregarGoogle(chave);
				const { Map } = await google.maps.importLibrary("maps");
				const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
				if (cancelado) return;
				const pos = temPonto ? { lat: Number(lat), lng: Number(lng) } : { lat: -7.12, lng: -36.2 };
				mapa = new Map(elemento, {
					center: pos,
					zoom: temPonto ? 17 : 7,
					mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID",
					// Google's own is a light grey, a flash in the dark theme.
					backgroundColor: getComputedStyle(elemento).backgroundColor,
					mapTypeControl: true,
					streetViewControl: false,
				});
				const definir = (ponto: Coordenada) => {
					if (!marcador) {
						marcador = new AdvancedMarkerElement({
							map: mapa,
							position: ponto,
							gmpDraggable: editar,
							title: "Localização do imóvel",
						});
						// The listener goes away with the marker, which the cleanup takes off the map.
						if (editar) {
							const arrastavel = marcador;
							arrastavel.addEventListener("gmp-dragend", () => {
								const solto = arrastavel.position;
								if (solto) callback.current?.(new google.maps.LatLng(solto).toJSON());
							});
						}
					} else marcador.position = ponto;
				};
				if (temPonto) definir(pos);
				if (editar) {
					listeners.push(
						mapa.addListener("click", (evento: google.maps.MapMouseEvent) => {
							if (!evento.latLng) return;
							definir(evento.latLng.toJSON());
							callback.current?.(evento.latLng.toJSON());
						}),
					);
				}
			} catch {
				if (!cancelado) setErro("Não foi possível carregar o mapa.");
			}
		};
		void iniciarMapa();
		return () => {
			cancelado = true;
			listeners.forEach((ouvinte) => ouvinte.remove());
			if (marcador) marcador.map = null;
		};
	}, [chave, editar, lat, lng, temPonto]);
	return (
		<section className="crm-location">
			<div className="crm-native-map" ref={host}>
				{!chave && (
					<div className="crm-map-unavailable">
						<strong>Localização no Google Maps</strong>
						<p>
							O mapa interativo ficará disponível quando a chave do Google Maps estiver configurada.
						</p>
					</div>
				)}
			</div>
			{erro && <p role="alert">{erro}</p>}
			{!temPonto && (
				<p className="crm-notice">
					Localização exata ainda não cadastrada.{" "}
					{editar ?
						"Clique no mapa ou informe as coordenadas e salve o imóvel."
					:	"Defina o ponto na edição do imóvel para exibir o marcador. O mapa mostra apenas uma visão de referência."
					}
				</p>
			)}
			{editar ?
				<p className="crm-muted">
					{chave ?
						"Clique no mapa ou arraste o pino para ajustar o ponto exato."
					:	"Use as coordenadas manuais enquanto o mapa não estiver configurado."}
				</p>
			:	<>
					<p>{texto || "Endereço não informado"}</p>
					<div className="crm-action-row">
						<a
							className="crm-secondary"
							target="_blank"
							rel="noopener noreferrer"
							href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(temPonto ? `${lat},${lng}` : texto)}`}
						>
							Traçar rota ↗
						</a>
						<button
							type="button"
							className="crm-secondary"
							onClick={async () => {
								try {
									await navigator.clipboard.writeText(texto);
									setCopiado(true);
								} catch {
									setErro("Não foi possível copiar. Selecione o endereço acima.");
								}
							}}
						>
							{copiado ? "Endereço copiado" : "Copiar endereço"}
						</button>
					</div>
				</>
			}
		</section>
	);
}
