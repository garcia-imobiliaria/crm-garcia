"use client";

import { useState } from "react";

import { cookieDoTema, TEMAS } from "@/lib/tema";

import type { Tema } from "@/lib/tema";

/**
 * Keeps the theme in the cookie for the server's next render and applies it at once to every
 * element that carries `data-tema`.
 *
 * @param tema - The chosen theme.
 */
function aplicarTema(tema: Tema) {
	document.cookie = cookieDoTema(tema);
	for (const elemento of document.querySelectorAll("[data-tema]"))
		elemento.setAttribute("data-tema", tema);
}

/**
 * Theme switch of the side menu: System, Light or Dark.
 *
 * @param props - Component props.
 * @param props.inicial - Theme the server rendered with.
 *
 * @returns The rendered element.
 */
export default function SeletorTema({ inicial }: { inicial: Tema }) {
	const [tema, setTema] = useState(inicial);
	const escolher = (novo: Tema) => {
		aplicarTema(novo);
		setTema(novo);
	};
	return (
		<div role="group" aria-label="Tema" className="crm-tema">
			{TEMAS.map(([valor, rotulo]) => (
				<button
					key={valor}
					type="button"
					aria-pressed={tema === valor}
					onClick={() => escolher(valor)}
				>
					{rotulo}
				</button>
			))}
		</div>
	);
}
