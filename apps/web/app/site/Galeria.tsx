"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import type { ImovelVitrine } from "@/lib/tipos";

/**
 * Photo gallery of a showcase property with a full-screen viewer.
 *
 * @param props - Component props.
 * @param props.fotos - Photos to show.
 * @param props.titulo - Property title, for alternative texts.
 *
 * @returns The rendered element.
 */
export default function Galeria({
	fotos,
	titulo,
}: {
	fotos: ImovelVitrine["fotos"];
	titulo?: string | null;
}) {
	const [indice, setIndice] = useState(0),
		[aberta, setAberta] = useState(false);
	const mover = (passo: number) =>
		setIndice((atual) => (atual + passo + fotos.length) % fotos.length);
	useEffect(() => {
		if (!aberta) return;
		const anterior = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const key = (evento: KeyboardEvent) => {
			if (evento.key === "Escape") setAberta(false);
			if (evento.key === "ArrowRight") setIndice((atual) => (atual + 1) % fotos.length);
			if (evento.key === "ArrowLeft")
				setIndice((atual) => (atual - 1 + fotos.length) % fotos.length);
		};
		window.addEventListener("keydown", key);
		return () => {
			document.body.style.overflow = anterior;
			window.removeEventListener("keydown", key);
		};
	}, [aberta, fotos.length]);
	if (!fotos.length)
		return <div className="g-empty">Fotos em breve. Solicite mais informações à nossa equipe.</div>;
	const conteudo = (
		<>
			<button className="g-gallery-prev" onClick={() => mover(-1)} aria-label="Foto anterior">
				‹
			</button>
			<Image
				src={fotos[indice].url}
				alt={`${titulo || "Imóvel"} — foto ${indice + 1}`}
				fill
				unoptimized
				sizes="100vw"
				preload
			/>
			<button className="g-gallery-next" onClick={() => mover(1)} aria-label="Próxima foto">
				›
			</button>
			<span className="g-gallery-count">
				{indice + 1} / {fotos.length}
			</span>
		</>
	);
	return (
		<>
			<div className="g-gallery">
				{conteudo}
				<button className="g-gallery-expand" onClick={() => setAberta(true)}>
					Ampliar fotos ⤢
				</button>
			</div>
			{aberta && (
				<div
					className="g-lightbox"
					role="dialog"
					aria-modal="true"
					aria-label="Fotos do imóvel"
					onKeyDown={(evento) => {
						if (evento.key === "Tab") {
							const itens = [...evento.currentTarget.querySelectorAll("button")],
								primeiro = itens[0],
								ultimo = itens.at(-1);
							if (evento.shiftKey && document.activeElement === primeiro) {
								evento.preventDefault();
								ultimo?.focus();
							} else if (!evento.shiftKey && document.activeElement === ultimo) {
								evento.preventDefault();
								primeiro.focus();
							}
						}
					}}
				>
					<button autoFocus className="g-lightbox-close" onClick={() => setAberta(false)}>
						Fechar ×
					</button>
					<div className="g-lightbox-photo">{conteudo}</div>
					<div className="g-thumbs">
						{fotos.map((foto, posicao) => (
							<button
								key={posicao}
								onClick={() => setIndice(posicao)}
								aria-label={`Ver foto ${posicao + 1}`}
								aria-pressed={posicao === indice}
							>
								<Image src={foto.url} alt="" width={90} height={65} unoptimized />
							</button>
						))}
					</div>
				</div>
			)}
		</>
	);
}
