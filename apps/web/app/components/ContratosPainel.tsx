"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	agreementDetailResponse,
	propertyDetailResponse,
	contactDetailResponse,
	contactSpouseResponse,
	acknowledgement,
	type AgreementDetail,
	type AgreementListItem,
	type AgreementKind,
	type PropertyFile,
} from "@crm/shared";
import { enviarApi } from "@/lib/api-client";
import { hoje, moeda, dataBR } from "@/lib/contrato";
import { diasRestantes, pagamentoNoMes, resumoMensal, previstoNoMes } from "@/lib/contratos-painel";
import DownloadDocumento from "./DownloadDocumento";
import LocalizacaoImovel from "./LocalizacaoImovel";
import { mensagemDeErro } from "./tipos";

/** Selects contracts in place, keeping the list and monthly projection visible. */
export default function ContratosPainel({
	dados,
	modalidade,
	gestor,
}: {
	dados: AgreementListItem[];
	modalidade: AgreementKind;
	gestor: boolean;
}) {
	const router = useRouter();
	const [mes, setMes] = useState(() => hoje().slice(0, 7)),
		[ordem, setOrdem] = useState("fim"),
		[todos, setTodos] = useState(false),
		[selecionado, setSelecionado] = useState(""),
		[detalhe, setDetalhe] = useState<AgreementDetail | null>(null),
		[imovel, setImovel] = useState<PropertyFile | null>(null),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	const [conjuges, setConjuges] = useState<Record<string, string>>({});
	const [pares, setPares] = useState<Record<string, string>>({});
	const seq = useRef(0);
	const referencia = hoje();
	const lista = dados
		.filter((c) => todos || modalidade !== "locacao" || previstoNoMes(c, mes))
		.sort((a, b) =>
			ordem === "valor"
				? Number(b.valor) - Number(a.valor)
				: ordem === "endereco"
					? (a.imovel?.endereco ?? a.titulo).localeCompare(b.imovel?.endereco ?? b.titulo, "pt-BR")
					: (ordem === "fim_desc" ? -1 : 1) * (a.fim || "9999").localeCompare(b.fim || "9999"),
		);
	const total = resumoMensal(dados, mes);
	const atual = dados.find((c) => c.id === selecionado);
	async function selecionar(c: AgreementListItem) {
		const n = ++seq.current;
		setSelecionado(c.id);
		setDetalhe(null);
		setImovel(null);
		setConjuges({});
		setPares({});
		setErro("");
		setBusy(true);
		try {
			const r = await enviarApi(`/contratos/${c.id}`, agreementDetailResponse, { method: "GET" });
			if (!r || n !== seq.current) return;
			const p = await enviarApi(`/imoveis/${r.dados.imovel_id}`, propertyDetailResponse, {
				method: "GET",
			});
			const spouses: Record<string, string> = {};
			const paresNovos: Record<string, string> = {};
			if (r.dados.dados.externo) {
				await Promise.all(
					[...r.dados.dados.locadores, ...r.dados.dados.locatarios].map(async (c) => {
						if (!c.contato_id) return;
						const v = await enviarApi(`/contatos/${c.contato_id}/conjuges`, contactSpouseResponse, {
							method: "GET",
						});
						if (v?.dados.conjuge_id) {
							paresNovos[c.contato_id] = v.dados.conjuge_id;
							const pessoa = await enviarApi(
								`/contatos/${v.dados.conjuge_id}`,
								contactDetailResponse,
								{ method: "GET" },
							);
							if (pessoa) spouses[c.contato_id] = pessoa.dados.nome;
						} else if (v?.dados.sem_acesso) spouses[c.contato_id] = "Acesso restrito";
					}),
				);
			}
			if (n !== seq.current) return;
			setConjuges(spouses);
			setPares(paresNovos);
			setDetalhe(r.dados);
			setImovel(p?.dados ?? null);
		} catch (e) {
			if (n === seq.current) setErro(mensagemDeErro(e));
		} finally {
			if (n === seq.current) setBusy(false);
		}
	}
	async function excluir() {
		if (
			!atual ||
			!window.confirm(
				`Excluir “${atual.titulo}”? As versões e anexos serão preservados no histórico interno.`,
			)
		)
			return;
		setBusy(true);
		try {
			await enviarApi(`/contratos/${atual.id}?versao=${atual.versao}`, acknowledgement, {
				method: "DELETE",
			});
			seq.current++;
			setDetalhe(null);
			setSelecionado("");
			router.refresh();
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			{erro && (
				<p role="alert" className="crm-error-banner">
					{erro}
				</p>
			)}
			<div className="crm-agreements-toolbar">
				<label>
					Mês de referência{" "}
					<input type="month" value={mes} onChange={(e) => setMes(e.target.value)} />
				</label>
				<label>
					Ordenar por{" "}
					<select value={ordem} onChange={(e) => setOrdem(e.target.value)}>
						<option value="fim">Término mais próximo</option>
						<option value="fim_desc">Término mais distante</option>
						<option value="valor">Maior valor</option>
						<option value="endereco">Endereço</option>
					</select>
				</label>
				{modalidade === "locacao" && (
					<label className="crm-private-switch">
						<input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />{" "}
						Visualizar fora do mês
					</label>
				)}
			</div>
			<div className="crm-agreements-split">
				<aside aria-label="Lista de contratos" className="crm-agreements-list">
					<div className="crm-agreements-items">
						{lista.map((c) => {
							const dias = c.fim
								? Math.ceil((Date.parse(c.fim) - Date.parse(referencia)) / 86400000)
								: null;
							return (
								<button
									type="button"
									className={`crm-agreement-card ${selecionado === c.id ? "is-selected" : ""}`}
									key={c.id}
									aria-pressed={selecionado === c.id}
									onClick={() => void selecionar(c)}
								>
									<span className="crm-agreement-thumb">
										{c.imovel?.foto ? (
											<Image src={c.imovel.foto} alt="" width={140} height={105} unoptimized />
										) : (
											<span className="crm-agreement-no-photo">Sem foto</span>
										)}
										<small>{c.gestao?.uso || "Uso não informado"}</small>
									</span>
									<span className="crm-agreement-summary">
										<strong>{c.imovel?.endereco || c.titulo}</strong>
										<span>{c.locatarios.join(", ") || "Participante não informado"}</span>
										<b>{moeda(c.valor)}</b>
										{c.proprio && <small>Próprio</small>}
										{modalidade !== "venda" && (
											<small>
												{dias === null
													? "Sem término informado"
													: dias < 0
														? "Prazo encerrado"
														: `${String(dias)} dias para o término`}
											</small>
										)}
										{modalidade !== "venda" && dias !== null && dias >= 0 && dias <= 45 && (
											<span
												className="crm-agreement-alert"
												title="Contrato termina em até 45 dias"
												aria-label="Contrato próximo do término"
											>
												<svg
													width="14"
													height="14"
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													aria-hidden="true"
												>
													<path d="M6 8a6 6 0 0 1 12 0v7l2 3H4l2-3V8m4 13h4" />
												</svg>{" "}
												<span>Vence em {dias} dias</span>
											</span>
										)}
									</span>
								</button>
							);
						})}
						{!lista.length && <p className="crm-empty">Nenhum contrato neste período.</p>}
					</div>
					{modalidade === "locacao" && (
						<footer className="crm-agreement-totals">
							<span>{total.quantidade} contratos · previsão do mês</span>
							<strong>Aluguéis: {moeda(String(total.aluguel))}</strong>
							<span>Administração: {moeda(String(total.administracao))}</span>
							<span>Próprio: {moeda(String(total.proprio))}</span>
						</footer>
					)}
				</aside>
				<div className="crm-agreement-detail" aria-live="polite" aria-busy={busy}>
					{busy ? (
						<p className="crm-empty">Carregando contrato…</p>
					) : detalhe && atual ? (
						<>
							<header className="crm-agreement-hero">
								{atual.imovel?.foto && (
									<Image
										src={atual.imovel.foto}
										width={360}
										height={200}
										alt="Foto principal do imóvel"
										unoptimized
									/>
								)}
								<div>
									<h2>{detalhe.titulo}</h2>
									<p>{atual.imovel?.endereco}</p>
								</div>
								<div className="crm-agreement-detail-actions crm-contract-row-actions">
									<Link
										className="crm-contract-edit"
										href={`/contratos/${detalhe.id}`}
										aria-label={`Editar ${detalhe.titulo}`}
									>
										Editar ✎
									</Link>
									{gestor && (
										<button
											className="crm-contract-delete"
											onClick={() => void excluir()}
											aria-label={`Excluir ${detalhe.titulo}`}
										>
											Excluir 🗑
										</button>
									)}
								</div>
							</header>
							<section className="crm-sheet">
								<h2>Valores e pagamento</h2>
								<dl className="crm-agreement-facts">
									<div>
										<dt>{modalidade === "venda" ? "Valor do contrato" : "Aluguel mensal"}</dt>
										<dd>{moeda(detalhe.dados.aluguel)}</dd>
									</div>
									<div>
										<dt>{modalidade === "venda" ? "Comissão" : "Administração"}</dt>
										<dd>
											{modalidade === "venda"
												? detalhe.dados.financeiro
													? `${detalhe.dados.financeiro.comissao_percentual}% · ${moeda(detalhe.dados.financeiro.comissao_valor)}`
													: "venda" in detalhe.dados
														? moeda(detalhe.dados.venda.comissao)
														: `5% · ${moeda(String(Number(atual.valor) * 0.05))}`
												: atual.proprio
													? "Próprio · sem taxa de administração"
													: atual.gestao?.administracao_percentual !== undefined
														? `${atual.gestao.administracao_percentual}% · ${moeda(String((Number(atual.valor) * Number(atual.gestao.administracao_percentual)) / 100))}`
														: atual.gestao?.administracao_valor
															? moeda(atual.gestao.administracao_valor)
															: "Não informada"}
										</dd>
									</div>
									<div>
										<dt>{modalidade === "venda" ? "Data de pagamento" : "Dia de pagamento"}</dt>
										<dd>
											{dataBR(
												modalidade === "venda"
													? detalhe.dados.financeiro?.pagamento || atual.gestao?.vencimento
													: pagamentoNoMes(
															atual.gestao?.dia_pagamento ??
																Number(atual.gestao?.vencimento?.slice(8, 10)),
															referencia.slice(0, 7),
														),
											) || "Não informada"}
										</dd>
									</div>
								</dl>
							</section>
							<section className="crm-sheet">
								<h2>Vigência</h2>
								<dl className="crm-agreement-facts">
									<div>
										<dt>{modalidade === "venda" ? "Data de fechamento" : "Início"}</dt>
										<dd>{dataBR(atual.inicio)}</dd>
									</div>
									<div>
										<dt>{modalidade === "venda" ? "Data de finalização" : "Fim"}</dt>
										<dd>{dataBR(atual.fim) || "Não informado"}</dd>
									</div>
									{modalidade !== "venda" && (
										<div>
											<dt>Dias restantes</dt>
											<dd>
												{diasRestantes(atual.fim, referencia) === null
													? "Não informado"
													: `${String(diasRestantes(atual.fim, referencia))} dias`}
											</dd>
										</div>
									)}
								</dl>
							</section>
							<section className="crm-sheet">
								<h2>Partes</h2>
								<div className="crm-agreement-minicards">
									{(
										[
											[
												modalidade === "venda" ? "Vendedores" : "Proprietários",
												detalhe.dados.locadores,
											],
											[
												modalidade === "venda" ? "Compradores" : "Inquilinos",
												detalhe.dados.locatarios,
											],
											["Fiadores", "fiadores" in detalhe.dados ? detalhe.dados.fiadores : []],
										] as const
									)
										.filter(([nome]) => modalidade !== "venda" || nome !== "Fiadores")
										.map(([nome, pessoas]) => (
											<article key={nome}>
												<h3>{nome}</h3>
												{pessoas.length ? (
													pessoas
														.filter((p, i, lista) => {
															if (modalidade !== "venda" || nome !== "Vendedores" || !p.contato_id)
																return true;
															return !lista
																.slice(0, i)
																.some(
																	(a) =>
																		("conjuge" in a && a.conjuge?.contato_id === p.contato_id) ||
																		(a.contato_id && pares[a.contato_id] === p.contato_id),
																);
														})
														.map((p, i) => (
															<div key={p.contato_id ?? i}>
																<strong>{p.nome}</strong>
																{"conjuge" in p && p.conjuge ? (
																	<p>Cônjuge: {p.conjuge.nome}</p>
																) : p.contato_id && conjuges[p.contato_id] ? (
																	<p>Cônjuge: {conjuges[p.contato_id]}</p>
																) : null}
															</div>
														))
												) : (
													<p>
														{nome === "Fiadores"
															? "garantia" in detalhe.dados
																? {
																		caucao: "Caução",
																		seguro: "Seguro-fiança",
																		fiador: "Fiador não informado",
																	}[detalhe.dados.garantia]
																: atual.gestao?.garantia || "Garantia não informada"
															: "Não informado"}
													</p>
												)}
											</article>
										))}
								</div>
							</section>
							<section className="crm-sheet">
								<h2>Documentos</h2>
								<div className="crm-agreement-minicards">
									<article>
										<h3>Contrato</h3>
										{gestor ? (
											atual.externo && !atual.arquivo ? (
												<p>Anexo pendente</p>
											) : (
												<Arquivos contrato={atual} />
											)
										) : (
											<p>Downloads disponíveis para a gestão.</p>
										)}
									</article>
									{modalidade === "venda" &&
										imovel?.acesso_documentos &&
										imovel.documentos
											?.filter((doc) => doc.tipo !== "contrato" || imovel.pode_baixar_contrato)
											.map((doc) => (
												<article key={doc.id}>
													<h3>{doc.tipo.replaceAll("_", " ")}</h3>
													<p>{doc.nome}</p>
													<a href={`/api/documentos/${doc.id}`} download>
														Baixar documento
													</a>
												</article>
											))}
									{modalidade !== "venda" && (
										<>
											<article>
												<h3>Contrato ADM</h3>
												{gestor && atual.com_administracao ? (
													<Arquivos contrato={atual} administracao />
												) : (
													<p>Documento não disponível.</p>
												)}
											</article>
											<article>
												{gestor && atual.imovel && (
													<Link
														href={`/imovel/${atual.imovel.id}/editar?vistoria=1&contrato=${atual.id}&modalidade=${modalidade}`}
														className="crm-link"
													>
														Adicionar características
													</Link>
												)}
												<h3>Vistoria</h3>
												<p>Ficha de entrada e saída</p>
												{gestor ? (
													<div className="crm-inspection-actions">
														<a
															href={`/api/contratos/${atual.id}/vistoria/pdf?visualizar=1`}
															target="_blank"
															rel="noopener noreferrer"
														>
															Visualizar ↗
														</a>
														<DownloadDocumento
															href={`/api/contratos/${atual.id}/vistoria/xlsx`}
															nome="Vistoria"
															formato="xlsx"
														>
															Baixar Excel
														</DownloadDocumento>
														<DownloadDocumento
															href={`/api/contratos/${atual.id}/vistoria/pdf`}
															nome="Vistoria"
															formato="pdf"
														>
															Baixar PDF
														</DownloadDocumento>
													</div>
												) : (
													<p>Downloads disponíveis para a gestão.</p>
												)}
											</article>
										</>
									)}
								</div>
							</section>
							{modalidade !== "venda" && (
								<section className="crm-sheet">
									<h2>Seguros</h2>
									{atual.gestao?.seguros?.length ? (
										atual.gestao.seguros.map((s, i) => (
											<article key={i}>
												<h3>{s.tipo}</h3>
												<p>
													Início: {dataBR(s.inicio) || "Não informado"} · Fim:{" "}
													{dataBR(s.fim) || "Não informado"}
												</p>
												<p>Apólice: {s.apolice || "Não informada"}</p>
												<p>
													Total: {s.valor ? moeda(s.valor) : "Não informado"} · Mensal:{" "}
													{s.mensal ? moeda(s.mensal) : "Não informado"}
												</p>
											</article>
										))
									) : (
										<p>Seguro-fiança e seguro incêndio: dados não informados.</p>
									)}
								</section>
							)}
							{imovel && (
								<section className="crm-sheet">
									<h2>Localização</h2>
									<LocalizacaoImovel imovel={imovel} />
								</section>
							)}
							<section className="crm-sheet">
								<h2>Histórico</h2>
								{detalhe.versoes.map((v) => (
									<p key={v.versao}>
										{gestor && !v.externo ? (
											<Link
												target="_blank"
												href={`/contratos/${detalhe.id}/visualizar?versao=${v.versao}`}
											>
												Sistema · versão {v.versao} ·{" "}
												{new Date(v.criado_em).toLocaleDateString("pt-BR")}
											</Link>
										) : (
											<>
												Versão {v.versao} · {v.externo ? "Externo" : "Sistema"} ·{" "}
												{new Date(v.criado_em).toLocaleDateString("pt-BR")}
											</>
										)}
									</p>
								))}
								{gestor &&
									detalhe.arquivos.map((a) => (
										<p key={a.id}>
											<Link
												target="_blank"
												href={`/contratos/${detalhe.id}/visualizar?arquivo=${a.id}`}
											>
												{a.nome} · {new Date(a.criado_em).toLocaleDateString("pt-BR")}
											</Link>
										</p>
									))}
							</section>
						</>
					) : (
						<p className="crm-empty">Nenhum contrato selecionado</p>
					)}
				</div>
			</div>
		</>
	);
}

/** Downloads preserve the original external file format and immutable history. */
function Arquivos({
	contrato: c,
	administracao = false,
}: {
	contrato: AgreementListItem;
	administracao?: boolean;
}) {
	const q = administracao ? "?tipo=administracao" : "";
	const arquivo = administracao ? null : c.arquivo;
	const pdf = arquivo?.mime === "application/pdf";
	return (
		<div className="crm-contract-files">
			<Link
				target="_blank"
				href={`/contratos/${c.id}/visualizar${q}`}
				aria-label={`Visualizar ${administracao ? "administração" : "PDF"} de ${c.titulo}`}
			>
				◉ Visualizar
			</Link>
			{pdf ? (
				<span>Word indisponível</span>
			) : (
				<DownloadDocumento
					nome={`${c.titulo}${administracao ? " - Administração" : ""}`}
					formato="docx"
					rotulo={`Baixar Word ${administracao ? "da administração de" : "de"} ${c.titulo}`}
					href={
						arquivo
							? `/api/contratos/${c.id}/documentos/${arquivo.id}`
							: `/api/contratos/${c.id}/baixar/docx${q}`
					}
				>
					Download Word
				</DownloadDocumento>
			)}
			<DownloadDocumento
				nome={`${c.titulo}${administracao ? " - Administração" : ""}`}
				formato="pdf"
				href={
					arquivo
						? `/api/contratos/${c.id}/documentos/${arquivo.id}${pdf ? "" : "?formato=pdf"}`
						: `/api/contratos/${c.id}/baixar/pdf${q}`
				}
			>
				Download PDF
			</DownloadDocumento>
		</div>
	);
}
