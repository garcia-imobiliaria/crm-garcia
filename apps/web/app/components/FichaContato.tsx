"use client";
import { acknowledgement } from "@crm/shared";
import Image from "next/image";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import ContatoEditor, { papeisContato } from "./ContatoEditor";
import DocumentosContato from "./DocumentosContato";
import RelacoesContato from "./RelacoesContato";
import { enviarApi } from "@/lib/api-client";
import { telefoneExibicao } from "@/lib/contato";
import { mensagemDeErro, type ContatoFicha, type ImovelOpcao } from "./tipos";
const data = (v: string) => new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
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
		[editando, setEditando] = useState(!contato || iniciarEdicao),
		[texto, setTexto] = useState(""),
		[imovel, setImovel] = useState(""),
		[papel, setPapel] = useState("inquilino"),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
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
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	const aposSalvar = (c: { id: string }) => {
		if (!contato) router.push(`/contatos/${c.id}`);
		else {
			setEditando(false);
			recarregar();
		}
	};
	return (
		<div className="crm-contact-detail">
			{contato && !editando && (
				<div className="crm-contact-edit-top">
					{embutido ? (
						<Link className="crm-primary" href={`/contatos/${contato.id}?editar=1`}>
							Editar contato
						</Link>
					) : (
						<button className="crm-primary" onClick={() => setEditando(true)}>
							Editar contato
						</button>
					)}
				</div>
			)}
			{!embutido && (
				<nav className="crm-detail-nav">
					<Link className="crm-secondary" href="/contatos">
						← Voltar aos contatos
					</Link>
				</nav>
			)}
			{editando || !contato ? (
				<>
					<h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">
						{contato ? "Editar contato" : "Novo contato"}
					</h1>
					<div className="crm-contact-form-centered">
						<ContatoEditor
							semTitulo
							inicial={contato ?? {}}
							onSalvar={aposSalvar}
							onCancelar={() => (contato ? setEditando(false) : router.push("/contatos"))}
						/>
					</div>
				</>
			) : (
				<>
					<header className="crm-contact-hero">
						<div className="crm-contact-identity">
							<span className="crm-contact-avatar">
								{contato.tem_foto ? (
									<Image
										unoptimized
										src={`/api/contatos/${contato.id}/foto`}
										alt="Foto do contato"
										width={72}
										height={96}
									/>
								) : (
									contato.nome.slice(0, 2).toUpperCase()
								)}
							</span>
							<div className="crm-contact-tags">
								{contato.papeis_efetivos.map((p) => (
									<span key={p}>{papeisContato[p] || p}</span>
								))}
							</div>
						</div>
						<h1 className="crm-contact-centered-name">{contato.nome}</h1>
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
									["Pessoa", contato.tipo_pessoa === "juridica" ? "Jurídica" : "Física"],
									["Telefone", telefoneExibicao(contato.telefone)],
									["E-mail", contato.email],
									["CPF", contato.cpf],
									["CNPJ", contato.cnpj],
									[
										"RG",
										contato.rg && [contato.rg, contato.orgao_expedidor].filter(Boolean).join(" "),
									],
									["Nacionalidade", contato.nacionalidade],
									["Estado civil", contato.estado_civil],
									["Profissão", contato.profissao],
									["Sexo", contato.sexo ? SEXOS[contato.sexo] : null],
									[
										"Telefones adicionais",
										(contato.telefones ?? [])
											.slice(1)
											.map((t) => telefoneExibicao(t.numero))
											.join(" · "),
									],
									[
										"Endereço",
										Object.values(contato.endereco ?? {})
											.filter(Boolean)
											.join(", "),
									],
									["Acesso", contato.privado ? "Privado" : "Compartilhado"],
								].map(([n, v]) => (
									<div key={n}>
										<dt>{n}</dt>
										<dd>{v || "Não informado"}</dd>
									</div>
								))}
							</dl>
						</section>
						<DocumentosContato contatoId={contato.id} onRefresh={recarregar} />
						<section className="crm-sheet">
							<h2>Imóveis vinculados</h2>
							<div className="crm-linked-properties">
								{contato.imoveis.map((i) => (
									<div key={i.id}>
										<Link href={`/imovel/${i.id}`}>
											<strong>{i.titulo || i.tipo_imovel}</strong>
											<small>
												{i.codigo_referencia} · {i.bairro}, {i.cidade}
											</small>
										</Link>
										<div className="crm-contact-tags">
											{i.papeis.map((p) => (
												<span key={p}>
													{papeisContato[p] || p}
													{VINCULOS_IMOVEL.includes(p) && (
														<button
															disabled={busy}
															aria-label={`Remover vínculo ${p} de ${i.codigo_referencia ?? ""}`}
															onClick={() =>
																void acao(`/contatos/${contato.id}/vinculos`, {
																	imovel_id: i.id,
																	papel: p,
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
										<select value={imovel} onChange={(e) => setImovel(e.target.value)}>
											<option value="">Selecione o imóvel</option>
											{opcoes.map((i) => (
												<option value={i.id} key={i.id}>
													{i.titulo || i.tipo_imovel} · {i.codigo_referencia}
												</option>
											))}
										</select>
									</label>
									<label className="crm-field">
										Vínculo
										<select value={papel} onChange={(e) => setPapel(e.target.value)}>
											{VINCULOS_IMOVEL.map((p) => (
												<option key={p} value={p}>
													{papeisContato[p] || "Interessado"}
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
									onChange={(e) => setTexto(e.target.value)}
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
								{contato.historico.map((h) => (
									<li key={h.id}>
										<time>{data(h.criado_em)}</time>
										<p>
											{h.texto ||
												"Atualização: " + h.campos.map((c) => c.replaceAll("_", " ")).join(", ")}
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
			)}
			{erro && (
				<p role="alert" className="crm-notice">
					{erro}
				</p>
			)}
		</div>
	);
}
