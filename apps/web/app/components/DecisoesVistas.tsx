"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { seenResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

/**
 * Tells the API that the broker has the new decisions of this page on screen, then refreshes the
 * number in the menu.
 *
 * @param props - Component props.
 * @param props.tipo - Kind of request.
 * @param props.ids - New decisions on this page.
 *
 * @returns Nothing visible.
 */
export function DecisoesVistas({ tipo, ids }: { tipo: "edicao" | "exclusao"; ids: string[] }) {
	const router = useRouter();
	const lista = ids.join(",");
	useEffect(() => {
		if (!lista) return;
		const marcar = async () => {
			try {
				await enviarApi(`/solicitacoes-${tipo}/vistas`, seenResponse, {
					body: { ids: lista.split(",") },
				});
				router.refresh();
			} catch {
				// As decisões continuam novas: a próxima visita à lista tenta de novo.
			}
		};
		void marcar();
	}, [lista, router, tipo]);
	return null;
}

/**
 * "Nova" mark of a decision. It keeps what it was when the list opened, so the highlight stays
 * during the visit even after the decision counts as seen.
 *
 * @param props - Component props.
 * @param props.nova - Whether the broker had not seen the decision.
 *
 * @returns The mark, or nothing.
 */
export function MarcaNova({ nova }: { nova: boolean }) {
	const [aoAbrir] = useState(nova);
	return aoAbrir ? <span className="crm-pill crm-request-new">Nova</span> : null;
}
