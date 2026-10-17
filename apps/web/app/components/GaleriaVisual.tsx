"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import FotoAmpliada from "./FotoAmpliada";

import type { TouchEvent } from "react";

import type { FotoGaleria } from "./tipos";

/**
 * Photo gallery of a property file with a full-screen viewer.
 *
 * @param props - Component props.
 * @param props.fotos - Photos to show.
 * @param props.titulo - Property title, for alternative texts.
 *
 * @returns The rendered element.
 */
export default function GaleriaVisual({ fotos, titulo }: { fotos: FotoGaleria[]; titulo: string }) {
	const [indice, setIndice] = useState(0),
		dialog = useRef<HTMLDialogElement>(null),
		abrir = useRef<HTMLButtonElement>(null),
		toque = useRef<number | null>(null),
		arrastou = useRef(false),
		scrollAnterior = useRef("");
	useEffect(() => {
		const dialogo = dialog.current;
		return () => {
			if (dialogo?.open) document.body.style.overflow = scrollAnterior.current;
		};
	}, []);
	useEffect(() => {
		if (dialog.current?.open)
			dialog.current
				.querySelector("[aria-current]")
				?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [indice]);
	const mudar = (passo: number) =>
		setIndice((atual) => (atual + passo + fotos.length) % fotos.length);
	function fechar() {
		dialog.current?.close();
		document.body.style.overflow = scrollAnterior.current;
		abrir.current?.focus();
	}
	function expandir() {
		scrollAnterior.current = document.body.style.overflow;
		dialog.current?.showModal();
		document.body.style.overflow = "hidden";
	}
	function inicio(evento: TouchEvent) {
		toque.current = evento.touches[0].clientX;
		arrastou.current = false;
	}
	function fim(evento: TouchEvent) {
		if (toque.current != null && Math.abs(evento.changedTouches[0].clientX - toque.current) > 45) {
			arrastou.current = true;
			mudar(evento.changedTouches[0].clientX < toque.current ? 1 : -1);
		}
		toque.current = null;
	}
	function clicar(acao: () => void) {
		if (arrastou.current) {
			arrastou.current = false;
			return;
		}
		acao();
	}
	const alt = `${titulo} — foto ${indice + 1}`;
	if (!fotos.length)
		return (
			<section className="crm-hero-gallery">
				<div className="crm-no-photo">
					⌂<p>Nenhuma foto cadastrada</p>
				</div>
			</section>
		);
	return (
		<>
			<section
				className="crm-hero-gallery crm-gallery-zones"
				aria-label="Fotos do imóvel"
				onTouchStart={inicio}
				onTouchEnd={fim}
			>
				<FotoAmpliada
					src={fotos[indice].url}
					alt={alt}
					width={1600}
					height={1000}
					preload
					className="crm-gallery-original"
				/>
				<button
					className="crm-zone crm-zone-left"
					aria-label="Foto anterior"
					disabled={fotos.length < 2}
					onClick={() => clicar(() => mudar(-1))}
				>
					‹
				</button>
				<button
					ref={abrir}
					className="crm-zone crm-zone-center"
					aria-label="Ampliar foto"
					onClick={() => clicar(expandir)}
				>
					<span>⛶ Ampliar foto</span>
				</button>
				<button
					className="crm-zone crm-zone-right"
					aria-label="Próxima foto"
					disabled={fotos.length < 2}
					onClick={() => clicar(() => mudar(1))}
				>
					›
				</button>
				<span className="crm-photo-count" aria-live="polite">
					{indice + 1} / {fotos.length}
				</span>
			</section>
			<dialog
				ref={dialog}
				className="crm-lightbox"
				aria-label="Galeria ampliada"
				onCancel={(evento) => {
					evento.preventDefault();
					fechar();
				}}
				onKeyDown={(evento) => {
					if (evento.key === "ArrowLeft") {
						evento.preventDefault();
						mudar(-1);
					}
					if (evento.key === "ArrowRight") {
						evento.preventDefault();
						mudar(1);
					}
				}}
			>
				<header>
					<div>
						<strong>{titulo}</strong>
						<span aria-live="polite">
							{indice + 1} de {fotos.length} fotos
						</span>
					</div>
					<button autoFocus className="crm-secondary" onClick={fechar}>
						Fechar ×
					</button>
				</header>
				<div className="crm-lightbox-image" onTouchStart={inicio} onTouchEnd={fim}>
					<FotoAmpliada
						src={fotos[indice].url}
						alt={alt}
						width={2400}
						height={1600}
						className="crm-gallery-original"
					/>
					<button
						className="crm-zone crm-zone-left"
						disabled={fotos.length < 2}
						aria-label="Foto anterior ampliada"
						onClick={() => clicar(() => mudar(-1))}
					>
						‹
					</button>
					<button
						className="crm-zone crm-zone-right"
						disabled={fotos.length < 2}
						aria-label="Próxima foto ampliada"
						onClick={() => clicar(() => mudar(1))}
					>
						›
					</button>
				</div>
				<nav className="crm-photo-thumbnails" aria-label="Miniaturas das fotos">
					{fotos.map((foto, posicao) => (
						<button
							key={foto.id || posicao}
							aria-label={`Ir para foto ${posicao + 1}`}
							aria-current={indice === posicao ? "true" : undefined}
							onClick={() => setIndice(posicao)}
						>
							<Image
								src={foto.url}
								alt={`Miniatura ${posicao + 1}`}
								width={100}
								height={70}
								unoptimized
								loading="lazy"
							/>
							<span>{posicao + 1}</span>
						</button>
					))}
				</nav>
			</dialog>
		</>
	);
}
