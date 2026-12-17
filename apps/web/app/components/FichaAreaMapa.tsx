"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { historicoMapeamento, imoveisMapeamento } from "@/lib/mapeamento-client";
import { medidasArea } from "@/lib/medidas-area";

import NegociarArea from "./NegociarArea";

import type { FichaArea } from "@crm/shared";

/** Read-only area file, linked properties and revision history. */
export default function FichaAreaMapa({
	area,
	fechar,
	excluir,
}: {
	area: FichaArea;
	fechar: () => void;
	excluir: () => void;
}) {
	const [imoveis, mostrar] = useState<
			{ id: string; nome: string; foto?: string | null; vinculado: boolean }[]
		>([]),
		[revisoes, historico] = useState<{ versao: number; data: string; dados: { nome: string } }[]>(
			[],
		),
		[aviso, avisar] = useState("");
	useEffect(() => {
		if (!area.id) return;
		const abort = new AbortController();
		void (async () => {
			try {
				const resposta = await fetch(`/api/mapeamento/${area.id}/imoveis`, {
					signal: abort.signal,
				});
				if (!resposta.ok) throw new Error("Vínculos indisponíveis.");
				const json = imoveisMapeamento.parse(await resposta.json());
				if (!abort.signal.aborted)
					mostrar(json.dados.filter((item: { vinculado: boolean }) => item.vinculado));
			} catch (erro) {
				if (!abort.signal.aborted) avisar(String(erro));
			}
		})();
		return () => abort.abort();
	}, [area.id, area.versao]);
	const medidas = medidasArea(area.pontos),
		dinheiro = (valor: number | undefined) =>
			valor == null ? "Não informado" : (
				valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
			),
		numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
	const completo = Boolean(
		area.ficha?.proprietario || area.ficha?.descricao || area.ficha?.valor != null,
	);
	async function lerHistorico() {
		if (!area.id) return;
		try {
			const resposta = await fetch(`/api/mapeamento/${area.id}/historico`);
			if (!resposta.ok) throw new Error("Histórico indisponível.");
			historico(historicoMapeamento.parse(await resposta.json()).dados);
		} catch (erro) {
			avisar(String(erro));
		}
	}
	return (
		<section className="crm-area-resumo crm-area-consulta">
			<header className="crm-area-ficha-cabecalho">
				<div>
					<small className="crm-eyebrow">FICHA DA ÁREA</small>
					<h2>{area.nome}</h2>
				</div>
				{area.editavel && area.versao > 0 && (
					<a
						className="crm-primary crm-area-editar"
						aria-label={`${completo ? "Editar ficha" : "Adicionar dados"} da área`}
						href={`/mapeamento/${area.id}/editar`}
					>
						<span aria-hidden="true">
							{completo ?
								<svg width="21" height="21" viewBox="0 0 24 24">
									<path
										d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14Z"
										fill="none"
										stroke="currentColor"
										strokeWidth="2"
									/>
								</svg>
							:	"＋"}
						</span>
						{completo ? "Editar ficha" : "Adicionar dados"}
					</a>
				)}
				{area.id && (
					<button
						className="crm-area-fechar"
						title="Fechar ficha"
						aria-label="Fechar ficha"
						onClick={fechar}
					>
						×
					</button>
				)}
			</header>
			<div className="crm-area-ficha-grid">
				<div className="crm-area-principal">
					<section className="crm-sheet">
						<h3>Preços e medidas</h3>
						<div className="crm-area-valores">
							<div>
								<small>Valor</small>
								<strong>{dinheiro(area.ficha?.valor)}</strong>
							</div>
							<div>
								<small>Área</small>
								<strong>{area.id ? `${numero(medidas.area)} m²` : "—"}</strong>
							</div>
							<div>
								<small>m²</small>
								<strong>
									{medidas.area && area.ficha?.valor != null ?
										dinheiro(area.ficha.valor / medidas.area)
									:	"—"}
								</strong>
							</div>
						</div>
						<section aria-label="Medidas dos lados">
							<h4>Medidas dos lados</h4>
							<div
								className="crm-area-lados"
								style={{
									gridTemplateColumns: `repeat(auto-fit,minmax(max(100px,calc(100% / ${Math.max(1, Math.ceil(medidas.lados.length / 2))} - 10px)),1fr))`,
								}}
							>
								{medidas.lados.map((lado, indice) => (
									<div key={indice}>
										<small>Lado {indice + 1}</small>
										<strong>{numero(lado)} m</strong>
									</div>
								))}
							</div>
						</section>
					</section>
					<section className="crm-sheet">
						<h3>Descrição</h3>
						<p style={{ whiteSpace: "pre-wrap" }}>
							{area.ficha?.descricao || "Descrição ainda não cadastrada."}
						</p>
					</section>
				</div>
				<aside className="crm-area-secundaria">
					<section className="crm-sheet">
						<h3>Proprietários e captador</h3>
						<small>Proprietários</small>
						<p>{area.ficha?.proprietario || "Não informado"}</p>
						<small>Captador</small>
						<p>{area.ficha?.captador || "Não informado"}</p>
					</section>
					<section className="crm-sheet">
						<h3>Imóveis vinculados</h3>
						{imoveis.length ?
							imoveis.map((item) => (
								<a className="crm-area-imovel-card" key={item.id} href={`/imovel/${item.id}`}>
									{item.foto ?
										<Image unoptimized src={item.foto} alt="" width={70} height={58} />
									:	<span className="crm-area-sem-foto">⌂</span>}
									<strong>{item.nome}</strong>
								</a>
							))
						:	<p className="crm-muted">Nenhum imóvel vinculado.</p>}
					</section>
				</aside>
			</div>
			<NegociarArea area={area} />
			<section className="crm-sheet">
				<details
					onToggle={(evento) => {
						if (evento.currentTarget.open) void lerHistorico();
					}}
				>
					<summary>Histórico da área</summary>
					{revisoes.map((revisao) => (
						<p key={revisao.versao}>
							Versão {revisao.versao} · {new Date(revisao.data).toLocaleString("pt-BR")} ·{" "}
							{revisao.dados.nome}
						</p>
					))}
				</details>
			</section>
			{aviso && <p role="status">{aviso}</p>}
			{area.editavel && (
				<button className="crm-danger" type="button" onClick={excluir}>
					Excluir polígono
				</button>
			)}
		</section>
	);
}
