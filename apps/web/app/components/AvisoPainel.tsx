"use client";

import { useEffect, useState } from "react";

import { semParametro } from "@/lib/avisos";

/**
 * Aviso que um redirecionamento deixa para a página de destino (`?aviso=<código>`), anunciado
 * a leitores de tela e fechável. O parâmetro sai da URL assim que o aviso aparece, então
 * recarregar ou navegar não o repete.
 *
 * @param props - Propriedades do componente.
 * @param props.texto - Texto do aviso; null não mostra nada.
 *
 * @returns O aviso, ou nada.
 */
export default function AvisoPainel({ texto }: { texto: string | null }) {
	const [fechado, setFechado] = useState(false);
	useEffect(() => {
		if (texto !== null)
			window.history.replaceState(null, "", semParametro(window.location.href, "aviso"));
	}, [texto]);
	if (texto === null || fechado) return null;
	return (
		<div role="status" className="crm-notice crm-panel-notice">
			<p>{texto}</p>
			<button type="button" className="crm-text-button" onClick={() => setFechado(true)}>
				Fechar aviso
			</button>
		</div>
	);
}
