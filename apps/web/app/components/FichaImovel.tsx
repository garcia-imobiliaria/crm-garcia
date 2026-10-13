"use client";
import type { ImovelCompleto } from "./tipos";
import { mensagemDeErro } from "./tipos";
import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import GaleriaVisual from "./GaleriaVisual";
import VoltarImoveis from "./VoltarImoveis";
import { enviarApi } from "@/lib/api-client";
import type { StatusImovel, Usuario } from "@/lib/tipos";
import CanalIcone from "./CanalIcone";
import PrecosDetalhe from "./PrecosDetalhe";
import LocalizacaoImovel from "./LocalizacaoImovel";
import DocumentosImovel from "./DocumentosImovel";
import CaracteristicasDetalhe from "./CaracteristicasDetalhe";
import ExcluirImovel from "./ExcluirImovel";
import RegistrarFechamento from "./RegistrarFechamento";
import LinkPublicoImovel from "./LinkPublicoImovel";
import { formatarValor } from "@/lib/formatacao";
import { endereco, tituloImovel } from "@/lib/apresentacao-imovel";
import { propertyDetailResponse, propertyWriteResponse } from "@crm/shared";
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
	const [i, setImovel] = useState<ImovelCompleto>(imovel),
		[descricao, setDescricao] = useState(false),
		[features, setFeatures] = useState(false),
		[salvando, setSalvando] = useState(false),
		[mensagem, setMensagem] = useState(""),
		[falha, setFalha] = useState(false);
	const fotos = i.fotos,
		gestao = ["administrador", "gerente"].includes(usuario.perfil),
		proprio = usuario.perfil === "corretor" && i.criado_por === usuario.id,
		podeEditar = gestao || proprio,
		podeMidia = podeEditar || usuario.perfil === "marketing";
	const requisitos = i.qualidade?.pendencias ?? [],
		qualidade = i.qualidade?.percentual ?? 0;
	async function atualizar() {
		const r = await enviarApi(`/imoveis/${i.id}`, propertyDetailResponse, { method: "GET" });
		if (r?.dados) setImovel(r.dados);
	}
	async function alterar(campo: string, valor: unknown) {
		setSalvando(true);
		setMensagem("");
		setFalha(false);
		try {
			await enviarApi(`/imoveis/${i.id}`, propertyWriteResponse, {
				method: "PUT",
				body: { [campo]: valor },
			});
			const atualizado = await enviarApi(`/imoveis/${i.id}`, propertyDetailResponse, {
				method: "GET",
			});
			if (atualizado?.dados) setImovel(atualizado.dados);
			setMensagem("Alteração salva.");
		} catch (e) {
			setMensagem(mensagemDeErro(e));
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
					checked={!!i[campo]}
					onChange={(e) => alterar(campo, e.target.checked)}
				/>
			</div>
		);
	}
	function toggleExtra(campo: string, nome: string) {
		return (
			<div className="crm-toggle-row" key={campo}>
				<span>{nome}</span>
				<input
					aria-label={nome}
					type="checkbox"
					role="switch"
					disabled={!podeEditar || salvando}
					checked={!!i.dados_complementares?.[campo]}
					onChange={(e) => alterar("dados_complementares", { [campo]: e.target.checked })}
				/>
			</div>
		);
	}
	const statusAtual = i.ativo === false ? "inativo" : i.status;
	return (
		<div className="crm-detail">
			<nav className="crm-detail-nav">
				<VoltarImoveis />
				{["administrador", "gerente", "corretor"].includes(usuario.perfil) && (
					<Link className="crm-primary" href={`/imovel/${i.id}/editar`}>
						Editar cadastro
					</Link>
				)}
			</nav>
			<GaleriaVisual fotos={fotos} titulo={tituloImovel(i)} />
			<div className="crm-gallery-footer">
				{podeMidia && (
					<Link className="crm-secondary" href={`/imovel/${i.id}/midia`}>
						Editar mídia ↗
					</Link>
				)}
			</div>
			<div className="crm-detail-heading">
				<div>
					<p className="crm-eyebrow">
						{i.tipo_imovel?.replaceAll("_", " ")} · CÓD. {i.codigo_referencia}
					</p>
					<div className="crm-title-tags">
						<h1>{tituloImovel(i)}</h1>
						<span className="crm-status-tag">{statusAtual ? status[statusAtual] : null}</span>
						{i.finalidade?.split("_").map((f) => (
							<span className={`crm-business-tag is-${f}`} key={f}>
								{f === "venda" ? "Venda" : f === "aluguel" ? "Aluguel" : "Temporada"}
							</span>
						))}
					</div>
					<p className="crm-permuta">
						{i.dados_complementares?.aceita_permuta === undefined
							? "Permuta: não informada"
							: i.dados_complementares.aceita_permuta
								? "⇄ Aceita permuta"
								: "Permuta: não aceita"}
					</p>
					<p>{endereco(i)}</p>
					<p>{[i.bairro, i.cidade, i.estado].filter(Boolean).join(" · ")}</p>
				</div>
			</div>
			<div className="crm-detail-facts">
				{(/terreno|lote/i.test(i.tipo_imovel || "")
					? [
							[
								"Área do terreno",
								i.dados_complementares?.area_terreno || i.area_total || i.area_util,
								"m²",
							],
							["Área total", i.area_total, "m²"],
						]
					: [
							["Área útil", i.area_util, "m²"],
							["Área construída", i.dados_complementares?.area_construida, "m²"],
							["Quartos", i.quartos],
							["Suítes", i.suites],
							["Banheiros", i.banheiros],
							["Vagas", i.vagas_garagem],
						]
				).map(([n, v, u]) => (
					<div key={n}>
						<strong>
							{v == null ? "—" : Number(v).toLocaleString("pt-BR")} {v != null ? u : ""}
						</strong>
						<span>{n}</span>
					</div>
				))}
			</div>
			<div className="crm-detail-columns">
				<div className="crm-detail-primary">
					<PrecosDetalhe imovel={i} />
					<section className="crm-sheet">
						<h2>Descrição</h2>
						<p className={`crm-description ${descricao ? "" : "is-collapsed"}`}>
							{i.descricao || "Descrição ainda não cadastrada."}
						</p>
						{!!i.descricao && (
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
							<CaracteristicasDetalhe imovel={i} />
						</div>
						{!!i.caracteristicas.length && (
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
						<LocalizacaoImovel imovel={i} />
					</section>
					<DocumentosImovel imovel={i} onRefresh={atualizar} />
					<section className="crm-sheet">
						<h2>Divulgação e desempenho</h2>
						<p className="crm-muted">Métricas indisponíveis até a conexão dos canais.</p>
						{["Site da imobiliária", "Grupo OLX · ZAP · VivaReal"].map((n, k) => (
							<article className="crm-channel" key={n}>
								<h3>
									<CanalIcone olx={!!k} />
									{n}
								</h3>
								{k === 0 ? (
									<>
										{toggle("publicado_site", "Publicar no site")}
										<div className="crm-channel-price-flags">
											{toggleExtra("exibir_valor_venda", "Exibir preço de venda")}
											{toggleExtra("exibir_valor_aluguel", "Exibir preço de locação")}
										</div>
									</>
								) : (
									<>
										{toggle("publicar_portais", "Publicar no Grupo OLX")}
										<div className="crm-toggle-row">
											<span>Destaque</span>
											<input
												aria-label="Destaque"
												type="checkbox"
												role="switch"
												disabled
												checked={!!i.destaque && !!i.publicar_portais}
												readOnly
											/>
										</div>
										<small>Cota disponível após conexão ao integrador.</small>
									</>
								)}
								<div className="crm-channel-metrics">
									{["Geral", "Mensal"].map((p) => (
										<div key={p}>
											<h4>{p}</h4>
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
									{i.criado_em
										? new Date(i.criado_em).toLocaleDateString("pt-BR")
										: "Não informado"}
								</p>
								{i.historico?.length ? (
									<ol>
										{i.historico.map((h, n) => (
											<li key={n}>
												<time>
													{new Date(h.criado_em).toLocaleString("pt-BR", {
														timeZone: "America/Sao_Paulo",
													})}
												</time>
												<p>{h.campos.map((c) => c.replaceAll("_", " ")).join(", ")}</p>
											</li>
										))}
									</ol>
								) : (
									<p>Sem alterações registradas.</p>
								)}
							</section>
							<section>
								<h3>Negócios no Arquivo</h3>
								{i.fechamentos?.length ? (
									<ol>
										{i.fechamentos.map((e) => (
											<li key={e.id}>
												<time>
													{new Date(e.data_evento).toLocaleDateString("pt-BR", { timeZone: "UTC" })}
												</time>
												<p>
													{e.modalidade === "venda" ? "Venda" : "Locação"} ·{" "}
													{formatarValor(
														e.modalidade === "venda" ? e.valor_venda : e.valor_aluguel,
													)}
												</p>
												{e.comissao != null && <p>Comissão: {formatarValor(e.comissao)}</p>}
												{gestao && <Link href={`/arquivo/${e.id}`}>Ver registro ↗</Link>}
											</li>
										))}
									</ol>
								) : (
									<p className="crm-muted">Nenhum fechamento registrado.</p>
								)}
							</section>
							<section>
								<h3>Documentos</h3>
								{i.documentos?.length ? (
									i.documentos.map((doc) => (
										<p key={doc.id}>
											{new Date(doc.criado_em).toLocaleDateString("pt-BR")} · {doc.nome}
										</p>
									))
								) : (
									<p className="crm-muted">Nenhum documento visível neste perfil.</p>
								)}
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
								{requisitos.map((r) => (
									<li key={r.codigo}>○ {r.nome}</li>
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
								value={i.ativo === false ? "inativo" : i.status}
								onChange={(e) => alterar("status", e.target.value)}
							>
								{Object.entries(status)
									.filter(([v]) => !["vendido", "alugado"].includes(v) || v === i.status)
									.map(([v, n]) => (
										<option key={v} value={v}>
											{n}
										</option>
									))}
							</select>
						</label>
						{gestao && (
							<RegistrarFechamento key={`${i.id}-${i.status}`} imovel={i} onRefresh={atualizar} />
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
							{i.atualizado_em
								? new Date(i.atualizado_em).toLocaleString("pt-BR", {
										timeZone: "America/Sao_Paulo",
									})
								: "Não informada"}
						</p>
					</section>
					<LinkPublicoImovel imovel={i} />
					<section className="crm-sheet">
						<h2>Corretor responsável / Captador</h2>
						<dl className="crm-unit-info">
							<div>
								<dt>Corretor responsável</dt>
								<dd>{i.responsaveis?.corretor || "Não informado"}</dd>
							</div>
							<div>
								<dt>Captador</dt>
								<dd>{i.responsaveis?.captador || "Não informado"}</dd>
							</div>
						</dl>
					</section>
					{(gestao || proprio) && (
						<section className="crm-sheet">
							<h2>Proprietários</h2>
							{i.proprietarios?.length ? (
								i.proprietarios.map((p, n) => (
									<div className="crm-owner" key={n}>
										<span>{p.nome.slice(0, 1)}</span>
										<div>
											<strong>{p.nome}</strong>
											<p>
												{p.percentual == null ? "Participação não informada" : `${p.percentual}%`}
											</p>
										</div>
									</div>
								))
							) : (
								<p className="crm-muted">Nenhum proprietário vinculado.</p>
							)}
						</section>
					)}
					{["administrador", "gerente", "corretor"].includes(usuario.perfil) && (
						<section className="crm-sheet">
							<ExcluirImovel id={i.id} perfil={usuario.perfil} />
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
