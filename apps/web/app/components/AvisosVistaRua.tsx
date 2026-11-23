"use client";

import { useEffect, useState } from "react";

import { consumoVistaRua } from "@/lib/mapeamento-client";

import type * as z from "zod";

/** Alertas de consumo do Street View para a administração, atualizados a cada 30 segundos. */
export default function AvisosVistaRua() {
	const [estado, mostrar] = useState<z.output<typeof consumoVistaRua> | null>(null);
	useEffect(() => {
		const abort = new AbortController();
		async function ler() {
			try {
				const resposta = await fetch("/api/mapeamento/street-view", {
					signal: abort.signal,
					cache: "no-store",
				});
				if (!resposta.ok) return;
				const consumo = consumoVistaRua.safeParse(await resposta.json());
				if (consumo.success) mostrar(consumo.data);
			} catch {
				// Falha de rede ou cancelamento: a próxima leitura tenta de novo.
			}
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
			{estado.avisos.map((limite) => (
				<p key={limite}>
					{limite.toLocaleString("pt-BR")} aberturas atingidas
					{limite === 5000 ? " · Novas aberturas bloqueadas" : ""}
				</p>
			))}
		</details>
	);
}
