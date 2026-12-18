"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

import { avisoPendente } from "@/lib/novidades";

import type { Novidade } from "@/lib/novidades";

/** Where each browser remembers the last version whose notice it saw. */
export const CHAVE_NOVIDADES_VISTAS = "crm:novidades-vistas";

/** Last version seen, kept in memory too so a browser without storage still closes the notice. */
let vistaNaMemoria: string | null = null;
const ouvintes = new Set<() => void>();

/**
 * Subscribes to changes of the last version seen, in this tab and in others.
 *
 * @param ouvinte - Called after a change.
 *
 * @returns Function that unsubscribes.
 */
function assinar(ouvinte: () => void): () => void {
	ouvintes.add(ouvinte);
	window.addEventListener("storage", ouvinte);
	return () => {
		ouvintes.delete(ouvinte);
		window.removeEventListener("storage", ouvinte);
	};
}

/**
 * Reads the last version seen in this browser.
 *
 * @returns The version, or an empty text when there is none.
 */
function lerVersaoVista(): string {
	try {
		return vistaNaMemoria ?? localStorage.getItem(CHAVE_NOVIDADES_VISTAS) ?? "";
	} catch {
		return vistaNaMemoria ?? "";
	}
}

/**
 * Remembers that this browser saw a version and tells the subscribers.
 *
 * @param versao - Version to remember.
 */
function gravarVersaoVista(versao: string): void {
	vistaNaMemoria = versao;
	try {
		localStorage.setItem(CHAVE_NOVIDADES_VISTAS, versao);
	} catch {
		// Storage is unavailable (private mode): the notice shows again after a reload.
	}
	for (const ouvinte of ouvintes) ouvinte();
}

/**
 * One-time notice after an update: shows once per browser when the running version has notes,
 * and is announced to screen readers. Opening the Novidades page counts as seeing it. The
 * server cannot read the browser's storage, so it renders nothing and the browser decides after
 * hydration (`getServerSnapshot` is null), which avoids a hydration mismatch.
 *
 * @param props - Component props.
 * @param props.versao - Version the panel is running.
 * @param props.novidades - Released versions and their notes.
 *
 * @returns The live region, with the notice inside when it is due.
 */
export default function AvisoNovidades({
	versao,
	novidades,
}: {
	versao: string;
	novidades: Novidade[];
}) {
	const pathname = usePathname();
	const vista = useSyncExternalStore(assinar, lerVersaoVista, () => null);
	const naPaginaNovidades = pathname === "/novidades";
	useEffect(() => {
		if (naPaginaNovidades) gravarVersaoVista(versao);
	}, [naPaginaNovidades, versao]);
	const visivel =
		vista !== null && !naPaginaNovidades && avisoPendente(novidades, versao, vista || null);
	return (
		<div role="status">
			{visivel && (
				<div className="crm-notice crm-aviso-novidades">
					<p>
						O CRM foi atualizado para a versão {versao}.{" "}
						<Link href="/novidades">Ver novidades</Link>
					</p>
					<button
						type="button"
						className="crm-text-button"
						onClick={() => {
							gravarVersaoVista(versao);
						}}
					>
						Fechar aviso
					</button>
				</div>
			)}
		</div>
	);
}
