"use client";
import { acknowledgement } from "@crm/shared";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import ContatoEditor, { papeisContato } from "./ContatoEditor";
import { enviarApi } from "@/lib/api-client";
import { mensagemDeErro, type ContatoFicha, type ImovelOpcao } from "./tipos";
const data = (v: string) => new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

/**
 * Contact file: details, notes and property links; opens the editor for a new contact.
 *
 * @param props - Component props.
 * @param props.contato - Contact; absent for a new one.
 * @param props.opcoes - Properties offered when linking.
 *
 * @returns The rendered element.
 */
export default function FichaContato({
	contato,
	opcoes = [],
}: {
	contato?: ContatoFicha | null;
	opcoes?: ImovelOpcao[];
}) {
	const router = useRouter(),
		[editando, setEditando] = useState(!contato),
		[texto, setTexto] = useState(""),
		[imovel, setImovel] = useState(""),
		[papel, setPapel] = useState("inquilino"),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	async function acao(url: string, body: Record<string, unknown>) {
		setBusy(true);
		setErro("");
		try {
			await enviarApi(url, acknowledgement, { method: "POST", body });
			setTexto("");
			router.refresh();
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
			router.refresh();
		}
	};
	return (
		<div className="crm-contact-detail">
			<nav className="crm-detail-nav">
				<Link className="crm-secondary" href="/contatos">
					← Voltar aos contatos
				</Link>
				{contato && !editando && (
					<button className="crm-primary" onClick={() => setEditando(true)}>
						Editar contato
					</button>
				)}
			</nav>
			{editando || !contato ? (
				<ContatoEditor
					inicial={contato ?? { papeis: ["lead"] }}
					onSalvar={aposSalvar}
					onCancelar={() => (contato ? setEditando(false) : router.push("/contatos"))}
				/>
			) : (
				<>
					<header className="crm-contact-hero">
						<span className="crm-contact-avatar">{contato.nome.slice(0, 2).toUpperCase()}</span>
						<div>
							<p className="crm-eyebrow">RELACIONAMENTO</p>
							<h1>{contato.nome}</h1>
							<div className="crm-contact-tags">
								{contato.papeis_efetivos.map((p) => (
									<span key={p}>{papeisContato[p] || p}</span>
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
					<div className="crm-detail-columns">
						<div className="crm-detail-primary">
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
														{["inquilino", "fiador", "interessado", "comprador"].includes(p) && (
															<button
																disabled={busy}
																aria-label={`Remover vínculo ${p} de ${i.codigo_referencia}`}
																onClick={() =>
																	acao(`/contatos/${contato.id}/vinculos`, {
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
												{["inquilino", "fiador", "interessado", "comprador"].map((p) => (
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
											acao(`/contatos/${contato.id}/vinculos`, { imovel_id: imovel, papel })
										}
									>
										Adicionar vínculo
									</button>
									<p className="crm-muted">
										Proprietários, captadores e corretores são vinculados na edição do imóvel.
									</p>
								</details>
							</section>
							<section className="crm-sheet">
								<h2>Histórico e atividades</h2>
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
									onClick={() => acao(`/contatos/${contato.id}/historico`, { texto })}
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
						<aside className="crm-detail-secondary">
							<section className="crm-sheet">
								<h2>Informações do contato</h2>
								<dl className="crm-unit-info">
									{[
										["Pessoa", contato.tipo_pessoa === "juridica" ? "Jurídica" : "Física"],
										["Telefone", contato.telefone],
										["E-mail", contato.email],
										["CPF", contato.cpf],
										["CNPJ", contato.cnpj],
										["RG", contato.rg],
									].map(([n, v]) => (
										<div key={n}>
											<dt>{n}</dt>
											<dd>{v || "Não informado"}</dd>
										</div>
									))}
								</dl>
							</section>
							<section className="crm-sheet">
								<h2>Cadastro</h2>
								<p className="crm-muted">Criado em {data(contato.criado_em)}</p>
								<p className="crm-muted">Atualizado em {data(contato.atualizado_em)}</p>
							</section>
						</aside>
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
