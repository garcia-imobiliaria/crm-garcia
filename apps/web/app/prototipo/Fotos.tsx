"use client";

import Image from "next/image";
import { useRef, useState } from "react";

import { foto } from "./dados";

/** Fotos do imóvel numa trilha que rola com o dedo, com contagem e botões. */
export default function Fotos({
	fotos,
	titulo,
	classe,
}: {
	fotos: string[];
	titulo: string;
	classe: string;
}) {
	const trilha = useRef<HTMLDivElement>(null);
	const [atual, setAtual] = useState(1);
	const mover = (passo: number) =>
		trilha.current?.scrollBy({
			left: passo * trilha.current.clientWidth * 0.8,
			behavior: "smooth",
		});
	return (
		<section className={classe} aria-label="Fotos do imóvel">
			<div
				ref={trilha}
				tabIndex={0}
				onScroll={(evento) => {
					const { scrollLeft, scrollWidth, clientWidth } = evento.currentTarget;
					const parte = scrollLeft / Math.max(1, scrollWidth - clientWidth);
					setAtual(1 + Math.round(parte * (fotos.length - 1)));
				}}
			>
				{fotos.map((id, posicao) => (
					<Image
						key={id}
						src={foto(id)}
						alt={`${titulo}, foto ${String(posicao + 1)}`}
						width={1200}
						height={900}
						sizes="(max-width: 700px) 100vw, 800px"
						loading={posicao < 2 ? "eager" : "lazy"}
					/>
				))}
			</div>
			<p>
				<button onClick={() => mover(-1)} aria-label="Fotos anteriores">
					‹
				</button>
				<span>
					{atual} de {fotos.length}
				</span>
				<button onClick={() => mover(1)} aria-label="Próximas fotos">
					›
				</button>
			</p>
		</section>
	);
}
