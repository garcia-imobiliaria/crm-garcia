"use client";

import Link from "next/link";
import { useState } from "react";

import { olxFeedAnswer } from "@crm/shared";

import { mensagemDeErro } from "./tipos";

import type { DadosGrupoOlx } from "./tipos";

/**
 * OLX feed check: listings ready for the portal, problems found and the XML export.
 *
 * @param props - Component props.
 * @param props.inicial - Check result rendered on the server.
 *
 * @returns The rendered element.
 */
export default function GrupoOlx({ inicial }: { inicial: DadosGrupoOlx }) {
	const [dados, setDados] = useState<DadosGrupoOlx>(inicial),
		[ocupado, setOcupado] = useState(false),
		[erro, setErro] = useState("");
	async function consultar(exportar = false) {
		setOcupado(true);
		setErro("");
		try {
			const r = await fetch("/api/integracoes/grupo-olx" + (exportar ? "?exportar=1" : ""), {
				cache: "no-store",
			});
			const j = olxFeedAnswer.parse(await r.json());
			if ("dados" in j) setDados(j.dados);
			if (!r.ok || !j.sucesso)
				throw Error(("mensagem" in j && j.mensagem) || "Não foi possível conferir os anúncios.");
			if (exportar) {
				const url = URL.createObjectURL(
					new Blob([j.dados.xml ?? ""], { type: "application/xml;charset=utf-8" }),
				);
				const a = document.createElement("a");
				a.href = url;
				a.download = "grupo-olx-vrsync.xml";
				a.click();
				setTimeout(() => URL.revokeObjectURL(url), 1000);
			}
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setOcupado(false);
		}
	}
	const pendentes = dados.imoveis.filter((i) => i.erros.length).length;
	return (
		<div className="crm-olx">
			<div className="crm-page-heading">
				<div>
					<span className="crm-olx-eyebrow">DIVULGAÇÃO · ZAP · VIVAREAL · OLX</span>
					<h1>Grupo OLX</h1>
					<p>Confira os anúncios e prepare a integração.</p>
				</div>
				<div className="crm-olx-actions">
					<button className="crm-secondary" disabled={ocupado} onClick={() => consultar()}>
						Conferir novamente
					</button>
					<button
						className="crm-primary"
						disabled={ocupado || !dados.exportavel}
						onClick={() => consultar(true)}
					>
						Baixar XML para revisão
					</button>
				</div>
			</div>
			<section className="crm-olx-notice">
				<strong>Preparação local · envio aos portais ainda não ativado</strong>
				<p>
					Marque “Publicar nos portais” na ficha do imóvel para incluí-lo nesta conferência. O
					arquivo usa VRSync e preserva venda e aluguel juntos. Baixar o XML não publica anúncios.
				</p>
				<p>
					A ativação exige endereço público para o feed e as fotos, configuração no CanalPro e
					conferência do retorno da integração. As fotos externas ainda precisam ser verificadas
					quanto a acesso, formato JPEG e tamanho.
				</p>
			</section>
			<div className="crm-olx-summary">
				<div>
					<strong>{dados.imoveis.length}</strong>
					<span>Anúncios selecionados</span>
				</div>
				<div>
					<strong>{pendentes}</strong>
					<span>Com ajustes necessários</span>
				</div>
				<div>
					<strong>{dados.ignorados}</strong>
					<span>Fora do status elegível</span>
				</div>
			</div>
			{erro && (
				<p role="alert" className="crm-olx-errors">
					{erro}
				</p>
			)}
			{!!dados.erros.length && (
				<section className="crm-sheet">
					<h2>Antes de exportar</h2>
					<ul className="crm-olx-errors">
						{dados.erros.map((e) => (
							<li key={e}>{e}</li>
						))}
					</ul>
					<p>
						O download é liberado quando todos os anúncios selecionados passam na conferência local.
					</p>
				</section>
			)}
			{!dados.imoveis.length && (
				<div className="crm-empty">
					<h2>Nenhum anúncio selecionado</h2>
					<p>Selecione imóveis disponíveis ou em negociação para começar.</p>
					<Link className="crm-primary" href="/">
						Ir para imóveis
					</Link>
				</div>
			)}
			<div className="crm-olx-list">
				{dados.imoveis.map((i) => (
					<article key={i.id} className="crm-sheet">
						<header>
							<div>
								<small>
									{i.codigo} ·{" "}
									{i.transacao === "Sale/Rent" ?
										"Venda e aluguel"
									: i.transacao === "For Sale" ?
										"Venda"
									:	"Aluguel"}
								</small>
								<h2>{i.titulo || "Sem título para anúncio"}</h2>
							</div>
							<Link className="crm-secondary" href={`/imovel/${i.id}/editar`}>
								Revisar imóvel
							</Link>
						</header>
						<span className={`crm-olx-badge ${i.erros.length ? "pending" : ""}`}>
							{i.erros.length ?
								`${i.erros.length} ajuste(s)`
							:	"Sem bloqueios locais · ativação pendente"}
						</span>
						{!!i.erros.length && (
							<ul className="crm-olx-errors">
								{i.erros.map((e, n) => (
									<li key={n}>{e}</li>
								))}
							</ul>
						)}
						{!!i.avisos.length && (
							<ul className="crm-olx-warnings">
								{i.avisos.map((e, n) => (
									<li key={n}>{e}</li>
								))}
							</ul>
						)}
						<details>
							<summary>Conferir características ({i.mapeamento.length})</summary>
							<p>
								As características também aparecem na descrição, separadas entre imóvel, condomínio
								e infraestrutura.
							</p>
							<div className="crm-olx-table">
								<table>
									<thead>
										<tr>
											<th>No CRM</th>
											<th>No arquivo do portal</th>
										</tr>
									</thead>
									<tbody>
										{i.mapeamento.map((c) => (
											<tr key={c.codigo}>
												<td>
													{c.nome}
													<small>
														{c.categoria === "condominio" ?
															"Condomínio"
														: c.categoria === "imovel" ?
															"Imóvel"
														:	"Infraestrutura"}
													</small>
												</td>
												<td>{c.destino || "Somente descrição (sem filtro equivalente)"}</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</details>
					</article>
				))}
			</div>
			<p className="crm-olx-footnote">
				A publicação efetiva depende do plano e da aceitação do Grupo OLX. Anúncios já cadastrados
				manualmente precisam ser conciliados antes de ativar o novo feed.{" "}
				<a
					href="https://developers.grupozap.com/feeds/integration.html"
					target="_blank"
					rel="noreferrer"
				>
					Documentação oficial ↗
				</a>
			</p>
		</div>
	);
}
