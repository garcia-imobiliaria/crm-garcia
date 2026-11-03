"use client";

import { useEffect, useState } from "react";

export default function AvisosVistaRua() {
	const [estado, mostrar] = useState<{ mes: string; eventos: number; avisos: number[] } | null>(
		null,
	);
	useEffect(() => {
		const abort = new AbortController();
		async function ler() {
			try {
				const r = await fetch("/api/mapeamento/street-view", {
					signal: abort.signal,
					cache: "no-store",
				});
				if (r.ok) mostrar(await r.json());
			} catch {}
		}
		void ler();
		const timer = setInterval(() => void ler(), 30000);
		return () => {
			clearInterval(timer);
			abort.abort();
		};
	}, []);
	if (!estado?.avisos.length) return null;
	return (
		<details className="crm-street-alert">
			<summary role="status">
				{estado.eventos >= 5000 ? "Street View bloqueado" : "Aviso de consumo do Street View"} ·{" "}
				{estado.eventos}/5.000
			</summary>
			<strong>{estado.mes}</strong>
			{estado.avisos.map((n) => (
				<p key={n}>
					{n.toLocaleString("pt-BR")} aberturas atingidas
					{n === 5000 ? " · Novas aberturas bloqueadas" : ""}
				</p>
			))}
		</details>
	);
}
