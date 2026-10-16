"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
	acknowledgement,
	agreementDetailResponse,
	type AgreementDetail,
	type AgreementKind,
	type AgreementListItem,
} from "@crm/shared";
import { enviarApi } from "@/lib/api-client";
import { dataBR, moeda } from "@/lib/contrato";
import { mensagemDeErro } from "./tipos";

/**
 * Names of the parties: first and last name when there are several.
 *
 * @param lista - Full names.
 *
 * @returns The names for the table cell.
 */
function nomes(lista: string[]): string {
	if (lista.length <= 1) return lista[0] ?? "—";
	return lista
		.map((n) => {
			const p = n.trim().split(/\s+/);
			return p.length > 1 ? `${p[0] ?? ""} ${p.at(-1) ?? ""}` : (p[0] ?? "");
		})
		.join(", ");
}

/**
 * Contracts of one modality: parties, value, dates, edit, delete and (for management) Word, PDF
 * and the history of versions and attached files.
 *
 * @param props - Component props.
 * @param props.dados - Rows of the list.
 * @param props.modalidade - Modality being listed.
 * @param props.gestor - Whether the user is management (downloads, delete).
 *
 * @returns The table, or the empty message.
 */
export default function ContratosTabela({
	dados,
	modalidade,
	gestor,
}: {
	dados: AgreementListItem[];
	modalidade: AgreementKind;
	gestor: boolean;
}) {
	const router = useRouter();
	const [excluindo, setExcluindo] = useState(""),
		[erro, setErro] = useState(""),
		[historicos, setHistoricos] = useState<Record<string, AgreementDetail | null>>({});
	async function excluir(c: AgreementListItem) {
		if (
			!window.confirm(
				`Excluir o contrato “${c.titulo}”? O imóvel ficará disponível para outro contrato. As versões e os anexos serão preservados no histórico interno.`,
			)
		)
			return;
		setExcluindo(c.id);
		setErro("");
		try {
			await enviarApi(`/contratos/${c.id}?versao=${String(c.versao)}`, acknowledgement, {
				method: "DELETE",
			});
			router.refresh();
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setExcluindo("");
		}
	}
	async function historico(c: AgreementListItem) {
		if (historicos[c.id]) {
			setHistoricos((a) => ({ ...a, [c.id]: null }));
			return;
		}
		try {
			const r = await enviarApi(`/contratos/${c.id}`, agreementDetailResponse, { method: "GET" });
			if (r) setHistoricos((a) => ({ ...a, [c.id]: r.dados }));
		} catch (e) {
			setErro(mensagemDeErro(e));
		}
	}
	const venda = modalidade === "venda";
	const colunas = [
		"Título",
		venda ? "Vendedor" : "Proprietário",
		venda ? "Comprador" : "Inquilino",
		"Valor",
		"Datas",
		...(gestor ? ["Arquivos Contrato", "Contrato ADM"] : []),
		"Histórico",
		"Contrato",
	];
	return (
		<>
			{erro && (
				<p role="alert" className="crm-error-banner">
					{erro}
				</p>
			)}
			{dados.length ? (
				<div className="crm-contract-table-wrap">
					<table className="crm-contract-table">
						<thead>
							<tr>
								{colunas.map((n) => (
									<th key={n}>{n}</th>
								))}
							</tr>
						</thead>
						<tbody>
							{dados.map((c) => {
								const pdfAnexo = c.arquivo?.mime === "application/pdf";
								const h = historicos[c.id];
								return (
									<tr key={c.id}>
										<td>
											{c.titulo}
											{c.arquivo && <small className="crm-muted"> · Externo</small>}
										</td>
										<td>{nomes(c.locadores)}</td>
										<td>{nomes(c.locatarios)}</td>
										<td>{moeda(c.valor)}</td>
										<td>
											<div className="crm-contract-dates">
												<span>
													{venda ? "Fechamento" : "Início"}: {dataBR(c.inicio)}
												</span>
												{!venda && <span>Fim: {dataBR(c.fim)}</span>}
											</div>
										</td>
										{gestor && (
											<>
												<td>
													<div className="crm-contract-files">
														{c.externo && !c.arquivo ? (
															<span className="crm-muted">Anexo pendente</span>
														) : (
															<>
																<Link
																	href={`/contratos/${c.id}/visualizar`}
																	target="_blank"
																	rel="noopener noreferrer"
																	aria-label={`Visualizar PDF de ${c.titulo}`}
																>
																	<IconeContrato tipo="olho" />
																	Visualizar
																</Link>
																{pdfAnexo ? (
																	<span
																		className="crm-muted"
																		title="O arquivo externo foi enviado somente em PDF"
																	>
																		Word indisponível
																	</span>
																) : (
																	<a
																		href={
																			c.arquivo
																				? `/api/contratos/${c.id}/documentos/${c.arquivo.id}`
																				: `/api/contratos/${c.id}/baixar/docx`
																		}
																		download
																		aria-label={`Baixar Word de ${c.titulo}`}
																	>
																		Download Word
																	</a>
																)}
																<a
																	href={
																		c.arquivo
																			? `/api/contratos/${c.id}/documentos/${c.arquivo.id}${pdfAnexo ? "" : "?formato=pdf"}`
																			: `/api/contratos/${c.id}/baixar/pdf`
																	}
																	download
																	aria-label={`Baixar PDF de ${c.titulo}`}
																>
																	Download PDF
																</a>
															</>
														)}
													</div>
												</td>
												<td>
													{c.com_administracao ? (
														<div className="crm-contract-files">
															<Link
																href={`/contratos/${c.id}/visualizar?tipo=administracao`}
																target="_blank"
																rel="noopener noreferrer"
																aria-label={`Visualizar administração de ${c.titulo}`}
															>
																<IconeContrato tipo="olho" />
																Visualizar
															</Link>
															<a
																href={`/api/contratos/${c.id}/baixar/docx?tipo=administracao`}
																download
																aria-label={`Baixar Word da administração de ${c.titulo}`}
															>
																Download Word
															</a>
															<a
																href={`/api/contratos/${c.id}/baixar/pdf?tipo=administracao`}
																download
																aria-label={`Baixar PDF da administração de ${c.titulo}`}
															>
																Download PDF
															</a>
														</div>
													) : (
														<span className="crm-muted">—</span>
													)}
												</td>
											</>
										)}
										<td>
											<button
												type="button"
												className="crm-text-button"
												aria-expanded={!!h}
												aria-label={`Histórico de ${c.titulo}`}
												onClick={() => void historico(c)}
											>
												Histórico
											</button>
											{h && (
												<div className="crm-contract-history">
													{gestor ? (
														<>
															{h.versoes
																.filter((v) => !v.externo)
																.slice(0, h.arquivos.length ? 1 : 2)
																.map((v) => (
																	<Link
																		key={v.versao}
																		target="_blank"
																		href={`/contratos/${c.id}/visualizar?versao=${String(v.versao)}`}
																	>
																		Sistema · versão {v.versao} ·{" "}
																		{new Date(v.criado_em).toLocaleDateString("pt-BR")}
																	</Link>
																))}
															{h.arquivos.slice(0, 1).map((a) => (
																<Link
																	key={a.id}
																	target="_blank"
																	href={`/contratos/${c.id}/visualizar?arquivo=${a.id}`}
																>
																	Externo · {new Date(a.criado_em).toLocaleDateString("pt-BR")} ·{" "}
																	{a.nome}
																</Link>
															))}
														</>
													) : (
														<span>Versão {c.versao}</span>
													)}
												</div>
											)}
										</td>
										<td>
											<div className="crm-contract-row-actions">
												<Link
													href={`/contratos/${c.id}`}
													className="crm-contract-edit"
													aria-label={`Editar ${c.titulo}`}
												>
													<IconeContrato tipo="lapis" />
													Editar
												</Link>
												{gestor && (
													<button
														type="button"
														className="crm-contract-delete"
														disabled={!!excluindo}
														aria-label={`Excluir ${c.titulo}`}
														onClick={() => void excluir(c)}
													>
														<IconeContrato tipo="lixeira" />
														{excluindo === c.id ? "Excluindo…" : "Excluir"}
													</button>
												)}
											</div>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			) : (
				<div className="crm-empty">Nenhum contrato nesta modalidade.</div>
			)}
		</>
	);
}

/**
 * Accessible actions use text labels; the accompanying icon is decorative.
 *
 * @param props - Component props.
 * @param props.tipo - Which icon to draw.
 *
 * @returns The decorative SVG.
 */
function IconeContrato(props: { tipo: "olho" | "lapis" | "lixeira" }) {
	const { tipo } = props;
	const desenho = {
		olho: "M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
		lapis: "m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5",
		lixeira: "M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7",
	};
	return (
		<svg
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.7"
			aria-hidden="true"
		>
			<path d={desenho[tipo]} />
		</svg>
	);
}
