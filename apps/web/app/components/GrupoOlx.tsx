"use client";

import Link from "next/link";
import { useState } from "react";

import { olxFeedAnswer } from "@crm/shared";

import { situacaoDoEnvio } from "@/lib/envio-olx";

import { mensagemDeErro } from "./tipos";

import type { OlxListing } from "@crm/shared";

import type { DadosGrupoOlx } from "./tipos";

const TRANSACOES = { "Sale/Rent": "Venda e aluguel", "For Sale": "Venda", "For Rent": "Aluguel" };

/**
 * One marked property: what keeps it out of the portal, what to check and how its features go.
 *
 * @param props - Component props.
 * @param props.imovel - The property as checked for the portal.
 *
 * @returns The rendered element.
 */
function Anuncio({ imovel }: { imovel: OlxListing }) {
	return (
		<article className="crm-sheet">
			<header>
				<div>
					<small>
						{imovel.codigo} · {TRANSACOES[imovel.transacao]}
					</small>
					<h3>{imovel.titulo || "Sem título para anúncio"}</h3>
				</div>
				<Link className="crm-secondary" href={`/imovel/${imovel.id}/editar`}>
					{imovel.erros.length ? "Corrigir imóvel" : "Editar imóvel"}
				</Link>
			</header>
			{!!imovel.erros.length && (
				<ul className="crm-olx-errors">
					{imovel.erros.map((mensagem, posicao) => (
						<li key={posicao}>{mensagem}</li>
					))}
				</ul>
			)}
			{!!imovel.avisos.length && (
				<ul className="crm-olx-warnings">
					{imovel.avisos.map((aviso, posicao) => (
						<li key={posicao}>{aviso}</li>
					))}
				</ul>
			)}
			{!!imovel.mapeamento.length && (
				<details>
					<summary>Conferir características ({imovel.mapeamento.length})</summary>
					<p>
						As características também aparecem na descrição, separadas entre imóvel, condomínio e
						infraestrutura.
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
								{imovel.mapeamento.map((caracteristica) => (
									<tr key={caracteristica.codigo}>
										<td>
											{caracteristica.nome}
											<small>
												{caracteristica.categoria === "condominio" ?
													"Condomínio"
												: caracteristica.categoria === "imovel" ?
													"Imóvel"
												:	"Infraestrutura"}
											</small>
										</td>
										<td>
											{caracteristica.destino || "Somente descrição (sem filtro equivalente)"}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</details>
			)}
		</article>
	);
}

/**
 * A titled group of listings.
 *
 * @param props - Component props.
 * @param props.id - Id that ties the heading to the section.
 * @param props.titulo - Heading.
 * @param props.descricao - What the group means.
 * @param props.imoveis - The listings; the group disappears without any.
 *
 * @returns The rendered element, or null.
 */
function Grupo({
	id,
	titulo,
	descricao,
	imoveis,
}: {
	id: string;
	titulo: string;
	descricao: string;
	imoveis: OlxListing[];
}) {
	if (!imoveis.length) return null;
	return (
		<section className="crm-olx-grupo" aria-labelledby={id}>
			<h2 id={id}>{titulo}</h2>
			<p>{descricao}</p>
			<div className="crm-olx-list">
				{imoveis.map((imovel) => (
					<Anuncio key={imovel.id} imovel={imovel} />
				))}
			</div>
		</section>
	);
}

/**
 * Grupo OLX page: whether listings are being sent, which ones go, which stay out and why.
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
			const resposta = await fetch(`/api/integracoes/grupo-olx${exportar ? "?exportar=1" : ""}`, {
				cache: "no-store",
			});
			const corpo = olxFeedAnswer.parse(await resposta.json());
			if ("dados" in corpo) setDados(corpo.dados);
			if (!resposta.ok || !corpo.sucesso)
				throw new Error(
					("mensagem" in corpo && corpo.mensagem) || "Não foi possível conferir os anúncios.",
				);
			if (exportar) {
				const url = URL.createObjectURL(
					new Blob([corpo.dados.xml ?? ""], { type: "application/xml;charset=utf-8" }),
				);
				const link = document.createElement("a");
				link.href = url;
				link.download = "grupo-olx-vrsync.xml";
				link.click();
				setTimeout(() => URL.revokeObjectURL(url), 1000);
			}
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setOcupado(false);
		}
	}
	const deFora = dados.imoveis.filter((imovel) => imovel.erros.length);
	const prontos = dados.imoveis.filter((imovel) => !imovel.erros.length);
	const tituloDosProntos =
		dados.ligado && dados.exportavel ? "Vão para o portal" : "Prontos para o portal";
	const situacao = situacaoDoEnvio(dados.ligado, dados.ultima_leitura);
	return (
		<div className="crm-olx">
			<div className="crm-page-heading">
				<div>
					<span className="crm-olx-eyebrow">DIVULGAÇÃO · ZAP · VIVAREAL · OLX</span>
					<h1>Grupo OLX</h1>
					<p>Os imóveis marcados com “Publicar no Grupo OLX” e o que o portal recebe de cada um.</p>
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
						Baixar arquivo
					</button>
				</div>
			</div>
			<section className="crm-olx-notice">
				<strong>{situacao.titulo}</strong>
				<p>{situacao.detalhe}</p>
			</section>
			<div className="crm-olx-summary">
				<div>
					<strong>{prontos.length}</strong>
					<span>{tituloDosProntos}</span>
				</div>
				<div>
					<strong>{deFora.length}</strong>
					<span>Ficam de fora</span>
				</div>
				<div>
					<strong>{dados.ignorados}</strong>
					<span>Marcados, mas vendidos, alugados ou inativos</span>
				</div>
			</div>
			{erro && (
				<p role="alert" className="crm-olx-errors">
					{erro}
				</p>
			)}
			{!!dados.imoveis.length && !!dados.erros.length && (
				<section className="crm-sheet">
					<h2>Por que não há arquivo</h2>
					<ul className="crm-olx-errors">
						{dados.erros.map((mensagem) => (
							<li key={mensagem}>{mensagem}</li>
						))}
					</ul>
				</section>
			)}
			{!dados.imoveis.length && (
				<div className="crm-empty">
					<h2>Nenhum imóvel marcado</h2>
					<p>Ligue “Publicar no Grupo OLX” no cadastro de um imóvel disponível ou em negociação.</p>
					<Link className="crm-primary" href="/">
						Ir para imóveis
					</Link>
				</div>
			)}
			<Grupo
				id="olx-de-fora"
				titulo="Ficam de fora"
				descricao="Têm algo a corrigir. Os outros anúncios seguem sem eles."
				imoveis={deFora}
			/>
			<Grupo
				id="olx-prontos"
				titulo={tituloDosProntos}
				descricao="Passaram na conferência do CRM. O portal ainda pode recusar um anúncio pelas regras e pelo plano dele."
				imoveis={prontos}
			/>
			<p className="crm-olx-footnote">
				O portal lê os anúncios sozinho, cerca de duas vezes por dia. Um imóvel que já tem anúncio
				feito à mão no Canal Pro é recusado até esse anúncio ser apagado lá.{" "}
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
