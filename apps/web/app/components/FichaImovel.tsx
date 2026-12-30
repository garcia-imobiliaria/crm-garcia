"use client";

import Link from "next/link";
import { useState } from "react";

import { propertyDetailResponse, propertyWriteResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { endereco, tituloImovel } from "@/lib/apresentacao-imovel";
import { contagemExibida } from "@/lib/contagem";
import { formatarValor, textoDaArea } from "@/lib/formatacao";
import { estaNoSite, mudancaDePrecoNoSite, precoNoSite } from "@/lib/publicacao";

import CanalIcone from "./CanalIcone";
import CaracteristicasDetalhe from "./CaracteristicasDetalhe";
import CompartilharImovel from "./CompartilharImovel";
import DocumentosImovel from "./DocumentosImovel";
import ExcluirImovel from "./ExcluirImovel";
import GaleriaVisual from "./GaleriaVisual";
import LinkPublicoImovel from "./LinkPublicoImovel";
import LocalizacaoImovel from "./LocalizacaoImovel";
import PrecosDetalhe from "./PrecosDetalhe";
import RegistrarFechamento from "./RegistrarFechamento";
import { mensagemDeErro } from "./tipos";
import VoltarImoveis from "./VoltarImoveis";

import type { CSSProperties, ReactNode } from "react";

import type { StatusImovel, Usuario } from "@/lib/tipos";

import type { DadosComplementaresDetalhe, ImovelCompleto } from "./tipos";

const status: Record<StatusImovel, string> = {
	disponivel: "Disponível",
	reservado: "Em negociação",
	alugado: "Alugado",
	vendido: "Vendido",
	inativo: "Inativo",
};

/**
 * Property file: gallery, prices, features, location, links, documents and the actions allowed to the user.
 *
 * @param props - Component props.
 * @param props.imovel - Property file.
 * @param props.usuario - Logged-in user.
 *
 * @returns The rendered element.
 */
export default function FichaImovel({
	imovel,
	usuario,
}: {
	imovel: ImovelCompleto;
	usuario: Usuario;
}) {
	const [imovelAtual, setImovel] = useState<ImovelCompleto>(imovel),
		[descricao, setDescricao] = useState(false),
		[features, setFeatures] = useState(false),
		[salvando, setSalvando] = useState(false),
		[mensagem, setMensagem] = useState(""),
		[falha, setFalha] = useState(false);
	const fotos = imovelAtual.fotos,
		gestao = ["administrador", "gerente"].includes(usuario.perfil),
		proprio = usuario.perfil === "corretor" && imovelAtual.criado_por === usuario.id,
		podeEditar = gestao || proprio,
		podeMidia = podeEditar || usuario.perfil === "marketing";
	const requisitos = imovelAtual.qualidade?.pendencias ?? [],
		qualidade = imovelAtual.qualidade?.percentual ?? 0;
	async function atualizar() {
		const resposta = await enviarApi(`/imoveis/${imovelAtual.id}`, propertyDetailResponse, {
			method: "GET",
		});
		if (resposta?.dados) setImovel(resposta.dados);
	}
	async function alterar(mudanca: Record<string, unknown>) {
		setSalvando(true);
		setMensagem("");
		setFalha(false);
		try {
			await enviarApi(`/imoveis/${imovelAtual.id}`, propertyWriteResponse, {
				method: "PUT",
				body: mudanca,
			});
			const atualizado = await enviarApi(`/imoveis/${imovelAtual.id}`, propertyDetailResponse, {
				method: "GET",
			});
			if (atualizado?.dados) setImovel(atualizado.dados);
			setMensagem("Alteração salva.");
		} catch (erro) {
			setMensagem(mensagemDeErro(erro));
			setFalha(true);
		} finally {
			setSalvando(false);
		}
	}
	function toggle(
		campo: "publicado_site" | "publicar_portais" | "tem_placa" | "visivel_corretores",
		nome: ReactNode,
	) {
		return (
			<div className="crm-toggle-row" key={campo}>
				<span>{nome}</span>
				<input
					aria-label={typeof nome === "string" ? nome : campo}
					role="switch"
					type="checkbox"
					disabled={!podeEditar || salvando}
					checked={!!imovelAtual[campo]}
					onChange={(evento) => alterar({ [campo]: evento.target.checked })}
				/>
			</div>
		);
	}
	function toggleExtra(campo: keyof DadosComplementaresDetalhe, nome: string) {
		return (
			<div className="crm-toggle-row" key={campo}>
				<span>{nome}</span>
				<input
					aria-label={nome}
					type="checkbox"
					role="switch"
					disabled={!podeEditar || salvando}
					checked={!!imovelAtual.dados_complementares?.[campo]}
					onChange={(evento) =>
						alterar({ dados_complementares: { [campo]: evento.target.checked } })
					}
				/>
			</div>
		);
	}
	function togglePreco(finalidade: "venda" | "aluguel", nome: string) {
		return (
			<div className="crm-toggle-row" key={finalidade}>
				<span>{nome}</span>
				<input
					aria-label={nome}
					type="checkbox"
					role="switch"
					disabled={!podeEditar || salvando}
					checked={precoNoSite(imovelAtual, finalidade)}
					onChange={(evento) =>
						alterar({ ...mudancaDePrecoNoSite(imovelAtual, finalidade, evento.target.checked) })
					}
				/>
			</div>
		);
	}
	const statusAtual = imovelAtual.ativo === false ? "inativo" : imovelAtual.status;
	return (
		<div className="crm-detail">
			<nav className="crm-detail-nav">
				<VoltarImoveis />
				{["administrador", "gerente", "corretor"].includes(usuario.perfil) && (
					<Link className="crm-primary" href={`/imovel/${imovelAtual.id}/editar`}>
						Editar cadastro
					</Link>
				)}
			</nav>
			<GaleriaVisual fotos={fotos} titulo={tituloImovel(imovelAtual)} />
			<div className="crm-gallery-footer">
				{podeMidia && (
					<Link className="crm-secondary" href={`/imovel/${imovelAtual.id}/midia`}>
						Editar mídia ↗
					</Link>
				)}
			</div>
			<div className="crm-detail-heading">
				<div>
					<p className="crm-eyebrow">
						{imovelAtual.tipo_imovel?.replaceAll("_", " ")} · CÓD. {imovelAtual.codigo_referencia}
					</p>
					<div className="crm-title-tags">
						<h1>{tituloImovel(imovelAtual)}</h1>
						<span className="crm-status-tag">{statusAtual ? status[statusAtual] : null}</span>
						{imovelAtual.finalidade?.split("_").map((finalidade) => (
							<span className={`crm-business-tag is-${finalidade}`} key={finalidade}>
								{finalidade === "venda" ?
									"Venda"
								: finalidade === "aluguel" ?
									"Aluguel"
								:	"Temporada"}
							</span>
						))}
					</div>
					<p className="crm-permuta">
						{imovelAtual.dados_complementares?.aceita_permuta === undefined ?
							"Permuta: não informada"
						: imovelAtual.dados_complementares.aceita_permuta ?
							"⇄ Aceita permuta"
						:	"Permuta: não aceita"}
					</p>
					<p>{endereco(imovelAtual)}</p>
					<p>
						{[imovelAtual.bairro, imovelAtual.cidade, imovelAtual.estado]
							.filter(Boolean)
							.join(" · ")}
					</p>
				</div>
				{estaNoSite(imovelAtual) && (
					<div className="crm-compartilhar">
						<CompartilharImovel imovel={imovelAtual} className="crm-primary" />
					</div>
				)}
			</div>
			<div className="crm-detail-facts">
				{(/terreno|lote/i.test(imovelAtual.tipo_imovel || "") ?
					[
						[
							"Área do terreno",
							textoDaArea(
								imovelAtual.area_terreno ?? imovelAtual.area_total ?? imovelAtual.area_util,
							),
						],
						["Área total", textoDaArea(imovelAtual.area_total)],
					]
				:	[
						["Área útil", textoDaArea(imovelAtual.area_util)],
						["Área construída", textoDaArea(imovelAtual.dados_complementares?.area_construida)],
						["Quartos", contagemExibida(imovelAtual.quartos, "traco")],
						["Suítes", contagemExibida(imovelAtual.suites, "traco")],
						["Banheiros", contagemExibida(imovelAtual.banheiros, "traco")],
						["Vagas", contagemExibida(imovelAtual.vagas_garagem, "traco")],
					]
				)
					.filter(([, valor]) => valor !== null)
					.map(([rotulo, valor]) => (
						<div key={rotulo}>
							<strong>{valor}</strong>
							<span>{rotulo}</span>
						</div>
					))}
			</div>
			<div className="crm-detail-columns">
				<div className="crm-detail-primary">
					<PrecosDetalhe imovel={imovelAtual} />
					<section className="crm-sheet">
						<h2>Descrição</h2>
						<p className={`crm-description ${descricao ? "" : "is-collapsed"}`}>
							{imovelAtual.descricao || "Descrição ainda não cadastrada."}
						</p>
						{!!imovelAtual.descricao && (
							<button
								className="crm-text-button"
								aria-expanded={descricao}
								onClick={() => setDescricao(!descricao)}
							>
								{descricao ? "Ver menos" : "Ver mais"}
							</button>
						)}
					</section>
					<section className="crm-sheet">
						<h2>Características</h2>
						<div className={features ? "" : "crm-features-collapsed"}>
							<CaracteristicasDetalhe imovel={imovelAtual} />
						</div>
						{!!imovelAtual.caracteristicas.length && (
							<button
								className="crm-text-button"
								aria-expanded={features}
								onClick={() => setFeatures(!features)}
							>
								{features ? "Ver menos" : "Ver todas as características"}
							</button>
						)}
					</section>
					<section className="crm-sheet">
						<h2>Localização</h2>
						<LocalizacaoImovel imovel={imovelAtual} />
					</section>
					<DocumentosImovel imovel={imovelAtual} onRefresh={atualizar} />
					<section className="crm-sheet">
						<h2>Divulgação e desempenho</h2>
						<p className="crm-muted">
							As visitas e os contatos gerados pelo anúncio ainda não são medidos.
						</p>
						{["Site da imobiliária", "Grupo OLX · ZAP · VivaReal"].map((canal, posicao) => (
							<article className="crm-channel" key={canal}>
								<h3>
									<CanalIcone olx={!!posicao} />
									{canal}
								</h3>
								{posicao === 0 ?
									<>
										{toggle("publicado_site", "Publicar no site")}
										<div className="crm-channel-price-flags">
											{togglePreco("venda", "Exibir preço de venda")}
											{togglePreco("aluguel", "Exibir preço de locação")}
										</div>
									</>
								:	<>
										{toggle("publicar_portais", "Publicar no Grupo OLX")}
										<div className="crm-toggle-row">
											<span>Destaque</span>
											<input
												aria-label="Destaque"
												type="checkbox"
												role="switch"
												disabled
												checked={!!imovelAtual.destaque && !!imovelAtual.publicar_portais}
												readOnly
											/>
										</div>
										<small>Cota disponível após conexão ao integrador.</small>
									</>
								}
								<div className="crm-channel-metrics">
									{["Geral", "Mensal"].map((periodo) => (
										<div key={periodo}>
											<h4>{periodo}</h4>
											<p>
												<strong>—</strong> Visualizações
											</p>
											<p>
												<strong>—</strong> Contatos
											</p>
										</div>
									))}
								</div>
							</article>
						))}
					</section>
					<details className="crm-sheet crm-history">
						<summary>
							Histórico do cadastro <span aria-hidden="true">⌄</span>
						</summary>
						<div className="crm-history-columns">
							<section>
								<h3>Imóvel e dados</h3>
								<p>
									Cadastrado:{" "}
									{imovelAtual.criado_em ?
										new Date(imovelAtual.criado_em).toLocaleDateString("pt-BR")
									:	"Não informado"}
								</p>
								{imovelAtual.historico?.length ?
									<ol>
										{imovelAtual.historico.map((alteracao, posicao) => (
											<li key={posicao}>
												<time>
													{new Date(alteracao.criado_em).toLocaleString("pt-BR", {
														timeZone: "America/Sao_Paulo",
													})}
												</time>
												<p>
													{alteracao.campos.map((campo) => campo.replaceAll("_", " ")).join(", ")}
												</p>
											</li>
										))}
									</ol>
								:	<p>Sem alterações registradas.</p>}
							</section>
							<section>
								<h3>Negócios no Arquivo</h3>
								{imovelAtual.fechamentos?.length ?
									<ol>
										{imovelAtual.fechamentos.map((fechamento) => (
											<li key={fechamento.id}>
												<time>
													{new Date(fechamento.data_evento).toLocaleDateString("pt-BR", {
														timeZone: "UTC",
													})}
												</time>
												<p>
													{fechamento.modalidade === "venda" ? "Venda" : "Locação"} ·{" "}
													{formatarValor(
														fechamento.modalidade === "venda" ?
															fechamento.valor_venda
														:	fechamento.valor_aluguel,
													)}
												</p>
												{fechamento.comissao != null && (
													<p>Comissão: {formatarValor(fechamento.comissao)}</p>
												)}
												{gestao && <Link href={`/arquivo/${fechamento.id}`}>Ver registro ↗</Link>}
											</li>
										))}
									</ol>
								:	<p className="crm-muted">Nenhum fechamento registrado.</p>}
							</section>
							<section>
								<h3>Documentos</h3>
								{imovelAtual.documentos?.length ?
									imovelAtual.documentos.map((documento) => (
										<p key={documento.id}>
											{new Date(documento.criado_em).toLocaleDateString("pt-BR")} · {documento.nome}
										</p>
									))
								:	<p className="crm-muted">Nenhum documento visível neste perfil.</p>}
							</section>
						</div>
					</details>
				</div>
				<aside className="crm-detail-secondary">
					<section className="crm-sheet">
						<div className="crm-quality">
							<strong style={{ "--quality": `${qualidade}%` } as CSSProperties}>
								{qualidade}%
							</strong>
							<div>
								<h2>Qualidade do anúncio</h2>
								<p>{qualidade === 100 ? "Cadastro completo" : "Há informações a completar"}</p>
							</div>
						</div>
						<details>
							<summary>Ver pendências de preenchimento</summary>
							<ul className="crm-quality-checks">
								{requisitos.map((requisito) => (
									<li key={requisito.codigo}>○ {requisito.nome}</li>
								))}
								{!requisitos.length && <li>Todos os critérios concluídos.</li>}
							</ul>
							<small>
								Fotos, endereço, cômodos e valores têm maior peso. Avaliação interna de
								preenchimento.
							</small>
						</details>
					</section>
					<section className="crm-sheet">
						<h2>Ajustes rápidos</h2>
						<label className="crm-status-field">
							<select
								aria-label="Situação do imóvel"
								disabled={!podeEditar || salvando}
								value={imovelAtual.ativo === false ? "inativo" : imovelAtual.status}
								onChange={(evento) => alterar({ status: evento.target.value })}
							>
								{Object.entries(status)
									.filter(
										([valor]) =>
											!["vendido", "alugado"].includes(valor) || valor === imovelAtual.status,
									)
									.map(([valor, rotulo]) => (
										<option key={valor} value={valor}>
											{rotulo}
										</option>
									))}
							</select>
						</label>
						{gestao && (
							<RegistrarFechamento
								key={`${imovelAtual.id}-${imovelAtual.status}`}
								imovel={imovelAtual}
								onRefresh={atualizar}
							/>
						)}
						{toggle("tem_placa", "Possui placa")}
						{toggleExtra("contrato_exclusividade", "Exclusividade")}
						{toggle("visivel_corretores", "Visível para outros corretores")}
						{!podeEditar && (
							<p className="crm-muted">
								Alterações de cadastro seguem as permissões do seu perfil.
							</p>
						)}
						<p className="crm-muted">
							Última atualização:{" "}
							{imovelAtual.atualizado_em ?
								new Date(imovelAtual.atualizado_em).toLocaleString("pt-BR", {
									timeZone: "America/Sao_Paulo",
								})
							:	"Não informada"}
						</p>
					</section>
					<LinkPublicoImovel imovel={imovelAtual} podePublicar={podeEditar} />
					<section className="crm-sheet">
						<h2>Corretor responsável / Captador</h2>
						<dl className="crm-unit-info">
							<div>
								<dt>Corretor responsável</dt>
								<dd>{imovelAtual.responsaveis?.corretor || "Não informado"}</dd>
							</div>
							<div>
								<dt>Captador</dt>
								<dd>{imovelAtual.responsaveis?.captador || "Não informado"}</dd>
							</div>
						</dl>
					</section>
					{(gestao || proprio) && (
						<section className="crm-sheet">
							<h2>Proprietários</h2>
							{imovelAtual.proprietarios?.length ?
								imovelAtual.proprietarios.map((proprietario, posicao) => (
									<div className="crm-owner" key={posicao}>
										<span>{proprietario.nome.slice(0, 1)}</span>
										<div>
											<strong>{proprietario.nome}</strong>
											<p>
												{proprietario.percentual == null ?
													"Participação não informada"
												:	`${proprietario.percentual}%`}
											</p>
										</div>
									</div>
								))
							:	<p className="crm-muted">Nenhum proprietário vinculado.</p>}
						</section>
					)}
					{["administrador", "gerente", "corretor"].includes(usuario.perfil) && (
						<section className="crm-sheet">
							<ExcluirImovel
								id={imovelAtual.id}
								perfil={usuario.perfil}
								pendente={imovel.pedidos_pendentes?.exclusao ?? false}
							/>
						</section>
					)}
				</aside>
			</div>
			{(mensagem || salvando) && (
				<div className="crm-save-toast" role={falha ? "alert" : "status"}>
					{salvando ? "Salvando…" : mensagem}
					{!salvando && (
						<button aria-label="Fechar mensagem" onClick={() => setMensagem("")}>
							×
						</button>
					)}
				</div>
			)}
		</div>
	);
}
