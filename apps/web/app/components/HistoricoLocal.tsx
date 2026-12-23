"use client";

import { useEffect, useState } from "react";

import { lerPaginaCatalogo } from "@/lib/catalogo";
import { formatarValor } from "@/lib/formatacao";
import { chaveLocal } from "@/lib/historico-local";

import type { PaginaCatalogo } from "@/lib/catalogo";

interface Carga {
	local: string;
	eventos: PaginaCatalogo["dados"];
	erro: string;
}

/** Negócios arquivados do mesmo imóvel, do mais recente ao mais antigo. */
export default function HistoricoLocal({ local, fechar }: { local: string; fechar: () => void }) {
	const [carga, guardar] = useState<Carga | null>(null);
	useEffect(() => {
		const abort = new AbortController();
		async function carregar() {
			try {
				let pagina = 1,
					total = 1;
				const itens: PaginaCatalogo["dados"] = [];
				do {
					const resposta = await fetch(
						`/api/arquivo?status=todos&periodo=todos&limit=100&page=${pagina}`,
						{ signal: abort.signal },
					);
					const dados = await lerPaginaCatalogo(resposta, "Falha ao carregar histórico");
					itens.push(...dados.dados.filter((evento) => chaveLocal(evento) === local));
					total = dados.total_paginas;
					pagina++;
				} while (pagina <= total);
				abort.signal.throwIfAborted();
				guardar({ local, eventos: itens, erro: "" });
			} catch (erro) {
				if (!abort.signal.aborted) guardar({ local, eventos: [], erro: String(erro) });
			}
		}
		void carregar();
		return () => abort.abort();
	}, [local]);
	const atual = carga?.local === local ? carga : null;
	const eventos = atual?.eventos ?? [];
	return (
		<aside aria-label="Histórico do local" className="rounded border bg-(--fundo-ffffff) p-4">
			<button onClick={fechar}>Fechar histórico</button>
			<h2>{eventos[0]?.titulo || "Histórico do local"}</h2>
			{atual?.erro || (!eventos.length && "Carregando negócios…")}
			{eventos.map((evento, indice) => (
				<details key={evento.id} open={indice === 0}>
					<summary>
						{String(evento.data_evento).slice(0, 10).split("-").reverse().join("/")} ·{" "}
						{evento.finalidade}
					</summary>
					<p>Área: {evento.area_terreno ?? evento.area_total ?? "—"} m²</p>
					<p>Valor: {formatarValor(evento.valor_venda ?? evento.valor_aluguel)}</p>
					<p>
						Comprador: {typeof evento.comprador === "string" ? evento.comprador : "Não informado"}
					</p>
					<p>Vendedor: {typeof evento.vendedor === "string" ? evento.vendedor : "Não informado"}</p>
					<a href={`/arquivo/${evento.id}`}>Ver ficha do negócio</a>
				</details>
			))}
		</aside>
	);
}
