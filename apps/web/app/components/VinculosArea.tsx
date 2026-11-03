"use client";

import { useEffect, useState } from "react";

import type { FichaArea } from "@crm/shared";

type Opcao = { id: string; nome: string; vinculado: boolean; sugerido: boolean };
export default function VinculosArea({ area }: { area: FichaArea }) {
	const [itens, mostrar] = useState<Opcao[]>([]),
		[busca, pesquisar] = useState(""),
		[erro, avisar] = useState("");
	const endpoint = "/api/mapeamento/" + area.id + "/imoveis";
	useEffect(() => {
		const abort = new AbortController();
		mostrar([]);
		avisar("");
		fetch(endpoint, { signal: abort.signal })
			.then(async (r) => {
				if (!r.ok) throw Error("Falha ao carregar vínculos.");
				mostrar((await r.json()).dados);
			})
			.catch((e) => {
				if (!abort.signal.aborted) avisar(String(e));
			});
		return () => abort.abort();
	}, [endpoint, area.versao]);
	async function mudar(item: Opcao) {
		try {
			const r = await fetch(endpoint, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ imovel: item.id, incluir: !item.vinculado }),
			});
			if (!r.ok) throw Error("Não foi possível alterar o vínculo.");
			mostrar(itens.map((x) => (x.id === item.id ? { ...x, vinculado: !item.vinculado } : x)));
		} catch (e) {
			avisar(String(e));
		}
	}
	return (
		<section>
			<h3>Imóveis vinculados</h3>
			{area.editavel && (
				<label>
					Buscar imóvel <input value={busca} onChange={(e) => pesquisar(e.target.value)} />
				</label>
			)}
			<ul>
				{itens
					.filter(
						(x) =>
							x.vinculado ||
							(area.editavel &&
								(x.sugerido ||
									(busca.trim() &&
										x.nome.toLocaleLowerCase().includes(busca.trim().toLocaleLowerCase())))),
					)
					.map((x) => (
						<li key={x.id}>
							<a href={"/imovel/" + x.id}>{x.nome}</a> {x.sugerido && "· Pin dentro da área"}{" "}
							{area.editavel && (
								<button onClick={() => void mudar(x)}>
									{x.vinculado ? "Desvincular" : "Vincular"}
								</button>
							)}
						</li>
					))}
			</ul>
			{erro}
		</section>
	);
}
