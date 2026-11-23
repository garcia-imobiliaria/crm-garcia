"use client";

import { useEffect, useState } from "react";

import { lerPaginaCatalogo } from "@/lib/catalogo";
import { formatarValor } from "@/lib/formatacao";
import { chaveLocal } from "@/lib/historico-local";

import type { PaginaCatalogo } from "@/lib/catalogo";

export default function HistoricoLocal({ local, fechar }: { local: string; fechar: () => void }) {
	const [eventos, mostrar] = useState<PaginaCatalogo["dados"]>([]),
		[erro, avisar] = useState("");
	useEffect(() => {
		const abort = new AbortController();
		mostrar([]);
		avisar("");
		void (async () => {
			let pagina = 1,
				total = 1;
			const itens: PaginaCatalogo["dados"] = [];
			do {
				const resposta = await fetch(
					"/api/arquivo?status=todos&periodo=todos&limit=100&page=" + pagina,
					{ signal: abort.signal },
				);
				const dados = await lerPaginaCatalogo(resposta, "Falha ao carregar histórico");
				itens.push(...dados.dados.filter((x) => chaveLocal(x) === local));
				total = dados.total_paginas;
				pagina++;
			} while (pagina <= total);
			abort.signal.throwIfAborted();
			mostrar(itens);
		})().catch((e) => {
			if (!abort.signal.aborted) avisar(String(e));
		});
		return () => abort.abort();
	}, [local]);
	return (
		<aside aria-label="Histórico do local" className="rounded border bg-white p-4">
			<button onClick={fechar}>Fechar histórico</button>
			<h2>{eventos[0]?.titulo || "Histórico do local"}</h2>
			{erro || (!eventos.length && "Carregando negócios…")}
			{eventos.map((x, indice) => (
				<details key={x.id} open={indice === 0}>
					<summary>
						{String(x.data_evento).slice(0, 10).split("-").reverse().join("/")} · {x.finalidade}
					</summary>
					<p>Área: {x.area_terreno ?? x.area_total ?? "—"} m²</p>
					<p>Valor: {formatarValor(x.valor_venda ?? x.valor_aluguel)}</p>
					<p>Comprador: {typeof x.comprador === "string" ? x.comprador : "Não informado"}</p>
					<p>Vendedor: {typeof x.vendedor === "string" ? x.vendedor : "Não informado"}</p>
					<a href={"/arquivo/" + x.id}>Ver ficha do negócio</a>
				</details>
			))}
		</aside>
	);
}
