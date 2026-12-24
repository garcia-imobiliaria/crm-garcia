"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { destinoDaAncora } from "@/lib/novidades";

/**
 * Follows the address's anchor on the Novidades page: `#0.2.5` opens that version, on load and when
 * the anchor changes. The server never sees the anchor, so this runs in the browser. A version
 * hidden by the area filter sends the page to the unfiltered view, keeping the anchor; every
 * version is there, so it happens once.
 *
 * @param props - Component props.
 * @param props.visiveis - Versions on the page.
 * @param props.todas - Every released version.
 *
 * @returns Nothing to show.
 */
export default function AncoraNovidades({
	visiveis,
	todas,
}: {
	visiveis: string[];
	todas: string[];
}) {
	const router = useRouter();
	useEffect(() => {
		const seguirAncora = () => {
			const destino = destinoDaAncora(window.location.hash, visiveis, todas);
			if (destino === "mostrar-tudo") router.replace(`/novidades${window.location.hash}`);
			if (destino !== "abrir") return;
			const versao = document.getElementById(window.location.hash.slice(1));
			if (versao instanceof HTMLDetailsElement) {
				versao.open = true;
				versao.scrollIntoView();
			}
		};
		seguirAncora();
		window.addEventListener("hashchange", seguirAncora);
		return () => {
			window.removeEventListener("hashchange", seguirAncora);
		};
	}, [visiveis, todas, router]);
	return null;
}
