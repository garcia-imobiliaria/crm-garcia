"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import type { SiteEventInput } from "@crm/shared";

/** Links that start a conversation with the agency. */
const LINKS_DE_CONTATO = 'a[href^="https://wa.me/"], a[href^="tel:"]';

/**
 * Sends one event. `sendBeacon` survives the page closing and never delays the visitor.
 *
 * @param evento - What happened.
 */
function enviar(evento: SiteEventInput) {
	navigator.sendBeacon(
		"/site/acessos",
		new Blob([JSON.stringify(evento)], { type: "application/json" }),
	);
}

/**
 * Counts each opening of a property page and each tap on a WhatsApp or phone link of the site. On
 * a property page, every such link counts for that property, the header's included.
 *
 * @returns Nothing: it only listens.
 */
export default function ContadorAcessos() {
	const caminho = usePathname();
	const imovelId = /\/imovel\/([0-9a-f-]{36})\/?$/.exec(caminho)?.[1];

	useEffect(() => {
		if (imovelId) enviar({ evento: "visualizacao", imovel_id: imovelId });
	}, [imovelId]);

	useEffect(() => {
		const aoTocar = ({ target }: MouseEvent) => {
			if (target instanceof Element && target.closest(LINKS_DE_CONTATO))
				enviar({ evento: "contato", imovel_id: imovelId });
		};
		// Na captura: conta mesmo que outro código da página trate o clique.
		document.addEventListener("click", aoTocar, true);
		return () => {
			document.removeEventListener("click", aoTocar, true);
		};
	}, [imovelId]);

	return null;
}
