"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { acknowledgement, agreementDetailResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { dataBR, moeda } from "@/lib/contrato";

import { mensagemDeErro } from "./tipos";

import type { AgreementDetail, AgreementKind, AgreementListItem } from "@crm/shared";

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
		.map((nome) => {
			const partes = nome.trim().split(/\s+/);
			return partes.length > 1 ? `${partes[0] ?? ""} ${partes.at(-1) ?? ""}` : (partes[0] ?? "");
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
	async function excluir(contrato: AgreementListItem) {
		if (
			!window.confirm(
				`Excluir o contrato “${contrato.titulo}”? O imóvel ficará disponível para outro contrato. As versões e os anexos serão preservados no histórico interno.`,
			)
		)
			return;
		setExcluindo(contrato.id);
		setErro("");
		try {
			await enviarApi(
				`/contratos/${contrato.id}?versao=${String(contrato.versao)}`,
				acknowledgement,
				{
					method: "DELETE",
				},
			);
			router.refresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setExcluindo("");
		}
	}
	async function historico(contrato: AgreementListItem) {
		if (historicos[contrato.id]) {
			setHistoricos((atual) => ({ ...atual, [contrato.id]: null }));
			return;
		}
		try {
			const resposta = await enviarApi(`/contratos/${contrato.id}`, agreementDetailResponse, {
				method: "GET",
			});
			if (resposta) setHistoricos((atual) => ({ ...atual, [contrato.id]: resposta.dados }));
		} catch (falha) {
			setErro(mensagemDeErro(falha));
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
			{dados.length ?
				<div className="crm-contract-table-wrap">
					<table className="crm-contract-table">
						<thead>
							<tr>
								{colunas.map((coluna) => (
									<th key={coluna}>{coluna}</th>
								))}
							</tr>
						</thead>
						<tbody>
							{dados.map((contrato) => {
								const pdfAnexo = contrato.arquivo?.mime === "application/pdf";
								const detalhe = historicos[contrato.id];
								return (
									<tr key={contrato.id}>
										<td>
											{contrato.titulo}
											{contrato.arquivo && <small className="crm-muted"> · Externo</small>}
										</td>
										<td>{nomes(contrato.locadores)}</td>
										<td>{nomes(contrato.locatarios)}</td>
										<td>{moeda(contrato.valor)}</td>
										<td>
											<div className="crm-contract-dates">
												<span>
													{venda ? "Fechamento" : "Início"}: {dataBR(contrato.inicio)}
												</span>
												{!venda && <span>Fim: {dataBR(contrato.fim)}</span>}
											</div>
										</td>
										{gestor && (
											<>
												<td>
													<div className="crm-contract-files">
														{contrato.externo && !contrato.arquivo ?
															<span className="crm-muted">Anexo pendente</span>
														:	<>
																<Link
																	href={`/contratos/${contrato.id}/visualizar`}
																	target="_blank"
																	rel="noopener noreferrer"
																	aria-label={`Visualizar PDF de ${contrato.titulo}`}
																>
																	<IconeContrato tipo="olho" />
																	Visualizar
																</Link>
																{pdfAnexo ?
																	<span
																		className="crm-muted"
																		title="O arquivo externo foi enviado somente em PDF"
																	>
																		Word indisponível
																	</span>
																:	<a
																		href={
																			contrato.arquivo ?
																				`/api/contratos/${contrato.id}/documentos/${contrato.arquivo.id}`
																			:	`/api/contratos/${contrato.id}/baixar/docx`
																		}
																		download
																		aria-label={`Baixar Word de ${contrato.titulo}`}
																	>
																		Download Word
																	</a>
																}
																<a
																	href={
																		contrato.arquivo ?
																			`/api/contratos/${contrato.id}/documentos/${contrato.arquivo.id}${pdfAnexo ? "" : "?formato=pdf"}`
																		:	`/api/contratos/${contrato.id}/baixar/pdf`
																	}
																	download
																	aria-label={`Baixar PDF de ${contrato.titulo}`}
																>
																	Download PDF
																</a>
															</>
														}
													</div>
												</td>
												<td>
													{contrato.com_administracao ?
														<div className="crm-contract-files">
															<Link
																href={`/contratos/${contrato.id}/visualizar?tipo=administracao`}
																target="_blank"
																rel="noopener noreferrer"
																aria-label={`Visualizar administração de ${contrato.titulo}`}
															>
																<IconeContrato tipo="olho" />
																Visualizar
															</Link>
															<a
																href={`/api/contratos/${contrato.id}/baixar/docx?tipo=administracao`}
																download
																aria-label={`Baixar Word da administração de ${contrato.titulo}`}
															>
																Download Word
															</a>
															<a
																href={`/api/contratos/${contrato.id}/baixar/pdf?tipo=administracao`}
																download
																aria-label={`Baixar PDF da administração de ${contrato.titulo}`}
															>
																Download PDF
															</a>
														</div>
													:	<span className="crm-muted">—</span>}
												</td>
											</>
										)}
										<td>
											<button
												type="button"
												className="crm-text-button"
												aria-expanded={!!detalhe}
												aria-label={`Histórico de ${contrato.titulo}`}
												onClick={() => void historico(contrato)}
											>
												Histórico
											</button>
											{detalhe && (
												<div className="crm-contract-history">
													{gestor ?
														<>
															{detalhe.versoes
																.filter((versao) => !versao.externo)
																.slice(0, detalhe.arquivos.length ? 1 : 2)
																.map((versao) => (
																	<Link
																		key={versao.versao}
																		target="_blank"
																		href={`/contratos/${contrato.id}/visualizar?versao=${String(versao.versao)}`}
																	>
																		Sistema · versão {versao.versao} ·{" "}
																		{new Date(versao.criado_em).toLocaleDateString("pt-BR")}
																	</Link>
																))}
															{detalhe.arquivos.slice(0, 1).map((arquivo) => (
																<Link
																	key={arquivo.id}
																	target="_blank"
																	href={`/contratos/${contrato.id}/visualizar?arquivo=${arquivo.id}`}
																>
																	Externo ·{" "}
																	{new Date(arquivo.criado_em).toLocaleDateString("pt-BR")} ·{" "}
																	{arquivo.nome}
																</Link>
															))}
														</>
													:	<span>Versão {contrato.versao}</span>}
												</div>
											)}
										</td>
										<td>
											<div className="crm-contract-row-actions">
												<Link
													href={`/contratos/${contrato.id}`}
													className="crm-contract-edit"
													aria-label={`Editar ${contrato.titulo}`}
												>
													<IconeContrato tipo="lapis" />
													Editar
												</Link>
												{gestor && (
													<button
														type="button"
														className="crm-contract-delete"
														disabled={!!excluindo}
														aria-label={`Excluir ${contrato.titulo}`}
														onClick={() => void excluir(contrato)}
													>
														<IconeContrato tipo="lixeira" />
														{excluindo === contrato.id ? "Excluindo…" : "Excluir"}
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
			:	<div className="crm-empty">Nenhum contrato nesta modalidade.</div>}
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
