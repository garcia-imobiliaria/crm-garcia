"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { createdIdResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { endereco, tituloImovel } from "@/lib/apresentacao-imovel";
import { formatarValor } from "@/lib/formatacao";

import CaracteristicasDetalhe from "./CaracteristicasDetalhe";
import GaleriaVisual from "./GaleriaVisual";
import LocalizacaoImovel from "./LocalizacaoImovel";
import PrecosDetalhe from "./PrecosDetalhe";
import { dadosDaResposta, mensagemDeErro } from "./tipos";

import type { Foto } from "@/lib/tipos";

import type { FotoGaleria, RegistroArquivo } from "./tipos";

/**
 * Archive event file: snapshot, photos and the action that reopens it as a property.
 *
 * @param props - Component props.
 * @param props.registro - Archive event.
 *
 * @returns The rendered element.
 */
export default function FichaArquivo({ registro }: { registro: RegistroArquivo }) {
	const router = useRouter(),
		[busy, setBusy] = useState(false),
		[erro, setErro] = useState(""),
		[expandido, setExpandido] = useState(false);
	const imovel = registro.dados;
	const fotos: FotoGaleria[] = ((imovel.fotos ?? []) as (Foto | string)[]).map((foto, posicao) =>
		typeof foto === "string" ? { id: posicao, url: foto } : foto,
	);
	async function reabrir() {
		setBusy(true);
		setErro("");
		try {
			const resposta = await enviarApi(`/arquivo/${registro.id}/reabrir`, createdIdResponse, {
				method: "POST",
				body: {},
			});
			router.push(`/imovel/${dadosDaResposta(resposta).id}`);
			router.refresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	return (
		<div className="crm-detail">
			<nav className="crm-detail-nav">
				<Link className="crm-secondary" href="/arquivo">
					← Voltar ao Arquivo
				</Link>
				{registro.imovel_id || registro.reaberto_imovel_id ?
					<button className="crm-primary" disabled={busy} onClick={reabrir}>
						{busy ? "Reabrindo…" : "Reabrir cadastro do imóvel"}
					</button>
				:	<Link className="crm-primary" href={`/imovel/novo?origem_arquivo=${registro.id}`}>
						Criar imóvel a partir deste registro
					</Link>
				}
			</nav>
			<p className="crm-notice">
				Registro histórico protegido. Para editar, reabra o cadastro do imóvel. As informações deste
				evento serão preservadas.
			</p>
			{erro && (
				<p role="alert" className="crm-notice">
					{erro}
				</p>
			)}
			<GaleriaVisual fotos={fotos} titulo={tituloImovel(imovel)} />
			<div className="crm-detail-heading crm-archive-heading">
				<div>
					<p className="crm-eyebrow">
						ARQUIVO ·{" "}
						{new Date(registro.data_evento).toLocaleDateString("pt-BR", { timeZone: "UTC" })}
					</p>
					<h1>{tituloImovel(imovel)}</h1>
					<p>{endereco(imovel)}</p>
					<p>{[imovel.bairro, imovel.cidade, imovel.estado].filter(Boolean).join(" · ")}</p>
				</div>
			</div>
			<div className="crm-detail-facts crm-archive-facts">
				{[
					["Área útil", imovel.area_util, "m²"],
					["Área construída", imovel.dados_complementares?.area_construida, "m²"],
					["Área do terreno", imovel.area_terreno ?? imovel.area_total, "m²"],
					["Quartos", imovel.quartos],
					["Suítes", imovel.suites],
					["Banheiros", imovel.banheiros],
					["Vagas", imovel.vagas_garagem],
				].map(([rotulo, valor, unidade]) => (
					<div key={rotulo}>
						<strong>
							{valor == null ? "—" : Number(valor).toLocaleString("pt-BR")}{" "}
							{valor != null ? unidade : ""}
						</strong>
						<span>{rotulo}</span>
					</div>
				))}
			</div>
			<div className="crm-detail-columns">
				<div className="crm-detail-primary">
					<PrecosDetalhe imovel={imovel} />
					<section className="crm-sheet">
						<h2>Descrição</h2>
						<p className={`crm-description ${expandido ? "" : "is-collapsed"}`}>
							{imovel.descricao || "Descrição não registrada."}
						</p>
						{imovel.descricao && (
							<button className="crm-text-button" onClick={() => setExpandido(!expandido)}>
								{expandido ? "Ver menos" : "Ver mais"}
							</button>
						)}
					</section>
					<section className="crm-sheet">
						<h2>Características registradas</h2>
						<CaracteristicasDetalhe imovel={imovel} />
						{!imovel.caracteristicas_detalhes?.length && (
							<p className="crm-muted">
								Este evento não contém um retrato detalhado das características. Dados atuais do
								imóvel não substituem o histórico.
							</p>
						)}
					</section>
					<section className="crm-sheet">
						<h2>Localização</h2>
						<LocalizacaoImovel imovel={imovel} />
					</section>
					<details className="crm-sheet">
						<summary>Outros dados registrados</summary>
						<dl className="crm-unit-info">
							{Object.entries(imovel)
								.filter(
									([chave, valor]) =>
										valor != null &&
										typeof valor !== "object" &&
										!["descricao", "titulo"].includes(chave),
								)
								.map(([chave, valor]) => (
									<div key={chave}>
										<dt>{chave.replaceAll("_", " ")}</dt>
										<dd>
											{typeof valor === "boolean" ?
												valor ?
													"Sim"
												:	"Não"
											:	String(valor)}
										</dd>
									</div>
								))}
							{Object.entries(imovel.dados_complementares ?? {})
								.filter(([, valor]) => valor != null && typeof valor !== "object")
								.map(([chave, valor]) => (
									<div key={chave}>
										<dt>{chave.replaceAll("_", " ")}</dt>
										<dd>
											{typeof valor === "boolean" ?
												valor ?
													"Sim"
												:	"Não"
											:	String(valor)}
										</dd>
									</div>
								))}
						</dl>
					</details>
				</div>
				<aside className="crm-detail-secondary">
					<section className="crm-sheet">
						<h2>Evento histórico</h2>
						<dl className="crm-unit-info">
							<div>
								<dt>Origem</dt>
								<dd>
									{
										{
											imobiliaria: "Nossa imobiliária",
											concorrente: "Concorrente",
											externo: "Corretor externo",
										}[registro.origem]
									}
								</dd>
							</div>
							<div>
								<dt>Data do negócio</dt>
								<dd>
									{new Date(registro.data_evento).toLocaleDateString("pt-BR", { timeZone: "UTC" })}
								</dd>
							</div>
							{registro.comissao != null && (
								<div>
									<dt>Comissão registrada</dt>
									<dd>{formatarValor(registro.comissao)}</dd>
								</div>
							)}
						</dl>
					</section>
					<section className="crm-sheet">
						<h2>Histórico do registro</h2>
						<p>
							Cadastrado em{" "}
							{new Date(registro.criado_em).toLocaleString("pt-BR", {
								timeZone: "America/Sao_Paulo",
							})}
						</p>
						{registro.reaberto_em && (
							<p>
								Cadastro do imóvel reaberto em{" "}
								{new Date(registro.reaberto_em).toLocaleString("pt-BR", {
									timeZone: "America/Sao_Paulo",
								})}
							</p>
						)}
						{(registro.reaberto_imovel_id || registro.imovel_id) && (
							<Link
								className="crm-secondary"
								href={`/imovel/${registro.reaberto_imovel_id || registro.imovel_id}`}
							>
								Ver cadastro atual ↗
							</Link>
						)}
					</section>
				</aside>
			</div>
		</div>
	);
}
