"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { acknowledgement } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { documentoExibicao, telefoneExibicao } from "@/lib/contato";

import FichaCadastralContato from "./cadastro/FichaCadastralContato";
import ContatoEditor, { papeisContato } from "./ContatoEditor";
import DocumentosContato from "./DocumentosContato";
import RelacoesContato from "./RelacoesContato";
import { mensagemDeErro } from "./tipos";

import type { ContatoFicha, ImovelOpcao } from "./tipos";

const data = (valor: string) =>
	new Date(valor).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
const SEXOS: Record<string, string> = {
	feminino: "Feminino",
	masculino: "Masculino",
	outro: "Outro",
	nao_informado: "Não informado",
};
const VINCULOS_IMOVEL = ["inquilino", "fiador", "interessado", "comprador"];

/**
 * Contact file: details, documents, linked properties, personal links and history, one after
 * the other; opens the editor for a new contact or on request. Inside the contact list
 * (`embutido`), editing opens the contact's own page.
 *
 * @param props - Component props.
 * @param props.contato - Contact; absent for a new one.
 * @param props.opcoes - Properties offered when linking.
 * @param props.embutido - Shown beside the contact list.
 * @param props.onRefresh - Reloads the contact; defaults to refreshing the page.
 * @param props.iniciarEdicao - Opens straight in the editor.
 *
 * @returns The rendered element.
 */
export default function FichaContato({
	contato,
	opcoes = [],
	embutido = false,
	onRefresh,
	iniciarEdicao = false,
}: {
	contato?: ContatoFicha | null;
	opcoes?: ImovelOpcao[];
	embutido?: boolean;
	onRefresh?: () => void;
	iniciarEdicao?: boolean;
}) {
	const router = useRouter(),
		idInformacoes = useId(),
		// A ficha só substitui o editor junto com os dados novos: antes disso, o que se abrisse nela
		// seria refeito quando a página atualizasse.
		[atualizando, iniciarAtualizacao] = useTransition(),
		[editando, setEditando] = useState(!contato || iniciarEdicao),
		[texto, setTexto] = useState(""),
		[imovel, setImovel] = useState(""),
		[papel, setPapel] = useState("inquilino"),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	const empresa = contato?.tipo_pessoa === "juridica";
	const recarregar = () => {
		if (onRefresh) onRefresh();
		else router.refresh();
	};
	async function acao(url: string, body: Record<string, unknown>) {
		setBusy(true);
		setErro("");
		try {
			await enviarApi(url, acknowledgement, { method: "POST", body });
			setTexto("");
			recarregar();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	const aposSalvar = (contatoSalvo: { id: string }) => {
		if (!contato) router.push(`/contatos/${contatoSalvo.id}`);
		else {
			iniciarAtualizacao(() => {
				setEditando(false);
				recarregar();
			});
		}
	};
	return (
		<div className="crm-contact-detail">
			{contato && !editando && (
				<div className="crm-contact-edit-top">
					{embutido ?
						<Link className="crm-primary" href={`/contatos/${contato.id}?editar=1`}>
							Editar contato
						</Link>
					:	<button className="crm-primary" onClick={() => setEditando(true)}>
							Editar contato
						</button>
					}
				</div>
			)}
			{!embutido && (
				<nav className="crm-detail-nav">
					<Link className="crm-secondary" href="/contatos">
						← Voltar aos contatos
					</Link>
				</nav>
			)}
			{editando || !contato ?
				<>
					<h1 className="text-2xl font-bold text-(--texto-1e2939) mt-2 mb-6">
						{contato ? "Editar contato" : "Novo contato"}
					</h1>
					<div className="crm-contact-form-centered" inert={atualizando}>
						<ContatoEditor
							semTitulo
							inicial={contato ?? {}}
							onSalvar={aposSalvar}
							onCancelar={() => (contato ? setEditando(false) : router.push("/contatos"))}
						/>
					</div>
				</>
			:	<>
					<header className="crm-contact-hero">
						<span className="crm-contact-avatar">
							{contato.tem_foto ?
								<Image
									unoptimized
									src={`/api/contatos/${contato.id}/foto`}
									alt="Foto do contato"
									width={72}
									height={96}
								/>
							:	contato.nome.slice(0, 2).toUpperCase()}
						</span>
						<div className="crm-contact-identity">
							<h1>{contato.nome}</h1>
							<div className="crm-contact-tags">
								{contato.papeis_efetivos.map((papel) => (
									<span key={papel}>{papeisContato[papel] || papel}</span>
								))}
							</div>
						</div>
					</header>
					{!!contato.conflitos.length && (
						<p role="status" className="crm-notice">
							Este cadastro já possuía dados repetidos: {contato.conflitos.join(", ")}. Os contatos
							foram preservados; revise antes de corrigir. Nenhuma fusão é automática.
						</p>
					)}
					<div className="crm-contact-sections">
						<section className="crm-sheet" aria-labelledby={idInformacoes}>
							<h2 id={idInformacoes}>Informações do contato</h2>
							<dl className="crm-unit-info crm-contact-info">
								{[
									["Pessoa", empresa ? "Jurídica" : "Física"],
									["Telefone", telefoneExibicao(contato.telefone)],
									["E-mail", contato.email],
									...[
										{ rotulo: "CPF", valor: documentoExibicao(contato.cpf, "cpf"), de: "fisica" },
										{
											rotulo: "CNPJ",
											valor: documentoExibicao(contato.cnpj, "cnpj"),
											de: "juridica",
										},
										{
											rotulo: "RG",
											valor:
												contato.rg &&
												[contato.rg, contato.orgao_expedidor].filter(Boolean).join(" "),
											de: "fisica",
										},
										{ rotulo: "Nacionalidade", valor: contato.nacionalidade, de: "fisica" },
										{ rotulo: "Estado civil", valor: contato.estado_civil, de: "fisica" },
										{ rotulo: "Profissão", valor: contato.profissao, de: "fisica" },
										{
											rotulo: "Sexo",
											valor: contato.sexo ? SEXOS[contato.sexo] : null,
											de: "fisica",
										},
									]
										// Vazio, só aparece o campo do próprio tipo de pessoa; preenchido, aparece sempre:
										// contatos importados podem ter CPF e CNPJ.
										.filter(({ valor, de }) => !!valor || (de === "juridica") === empresa)
										.map(({ rotulo, valor }) => [rotulo, valor]),
									[
										"Telefones adicionais",
										(contato.telefones ?? [])
											.slice(1)
											.map((telefone) => telefoneExibicao(telefone.numero))
											.join(" · "),
									],
									[
										"Endereço",
										Object.values(contato.endereco ?? {})
											.filter(Boolean)
											.join(", "),
									],
									["Acesso", contato.privado ? "Privado" : "Compartilhado"],
								].map(([rotulo, valor]) => (
									<div key={rotulo}>
										<dt>{rotulo}</dt>
										<dd>{valor || "Não informado"}</dd>
									</div>
								))}
							</dl>
						</section>
						<DocumentosContato contatoId={contato.id} onRefresh={recarregar} />
						<FichaCadastralContato
							key={`ficha-${contato.id}`}
							contatoId={contato.id}
							empresa={empresa}
						/>
						<section className="crm-sheet">
							<h2>Imóveis vinculados</h2>
							<div className="crm-linked-properties">
								{contato.imoveis.map((vinculo) => (
									<div key={vinculo.id}>
										<Link href={`/imovel/${vinculo.id}`}>
											<strong>{vinculo.titulo || vinculo.tipo_imovel}</strong>
											<small>
												{vinculo.codigo_referencia} · {vinculo.bairro}, {vinculo.cidade}
											</small>
										</Link>
										<div className="crm-contact-tags">
											{vinculo.papeis.map((papel) => (
												<span key={papel}>
													{papeisContato[papel] || papel}
													{VINCULOS_IMOVEL.includes(papel) && (
														<button
															disabled={busy}
															aria-label={`Remover vínculo ${papel} de ${vinculo.codigo_referencia ?? ""}`}
															onClick={() =>
																void acao(`/contatos/${contato.id}/vinculos`, {
																	imovel_id: vinculo.id,
																	papel,
																	remover: true,
																})
															}
														>
															×
														</button>
													)}
												</span>
											))}
										</div>
									</div>
								))}
							</div>
							{!contato.imoveis.length && (
								<p className="crm-muted">Nenhum imóvel vinculado no seu acesso.</p>
							)}
							<details className="crm-contact-link-form">
								<summary>Vincular a um imóvel</summary>
								<div className="crm-form-grid">
									<label className="crm-field">
										Imóvel
										<select value={imovel} onChange={(evento) => setImovel(evento.target.value)}>
											<option value="">Selecione o imóvel</option>
											{opcoes.map((opcao) => (
												<option value={opcao.id} key={opcao.id}>
													{opcao.titulo || opcao.tipo_imovel} · {opcao.codigo_referencia}
												</option>
											))}
										</select>
									</label>
									<label className="crm-field">
										Vínculo
										<select value={papel} onChange={(evento) => setPapel(evento.target.value)}>
											{VINCULOS_IMOVEL.map((opcao) => (
												<option key={opcao} value={opcao}>
													{papeisContato[opcao] || "Interessado"}
												</option>
											))}
										</select>
									</label>
								</div>
								<button
									className="crm-secondary"
									disabled={busy || !imovel}
									onClick={() =>
										void acao(`/contatos/${contato.id}/vinculos`, { imovel_id: imovel, papel })
									}
								>
									Adicionar vínculo
								</button>
								<p className="crm-muted">
									Proprietários, captadores e corretores são vinculados na edição do imóvel.
								</p>
							</details>
						</section>
						<RelacoesContato
							key={contato.atualizado_em}
							contatoId={contato.id}
							relacoes={contato.relacoes}
						/>
						<section className="crm-sheet">
							<h2>Histórico e atividades</h2>
							<p className="crm-muted">
								Criado em {data(contato.criado_em)} · Atualizado em {data(contato.atualizado_em)}
							</p>
							<label className="crm-field">
								Registrar atividade
								<textarea
									rows={3}
									maxLength={2000}
									value={texto}
									placeholder="Ex.: Contato realizado, visita combinada…"
									onChange={(evento) => setTexto(evento.target.value)}
								/>
							</label>
							<button
								className="crm-secondary"
								disabled={busy || !texto.trim()}
								onClick={() => void acao(`/contatos/${contato.id}/historico`, { texto })}
							>
								Adicionar ao histórico
							</button>
							<ol className="crm-contact-timeline">
								{contato.historico.map((evento) => (
									<li key={evento.id}>
										<time>{data(evento.criado_em)}</time>
										<p>
											{evento.texto ||
												`Atualização: ${evento.campos.map((campo) => campo.replaceAll("_", " ")).join(", ")}`}
										</p>
									</li>
								))}
								<li>
									<time>{data(contato.criado_em)}</time>
									<p>Contato cadastrado</p>
								</li>
							</ol>
						</section>
					</div>
				</>
			}
			{erro && (
				<p role="alert" className="crm-notice">
					{erro}
				</p>
			)}
		</div>
	);
}
