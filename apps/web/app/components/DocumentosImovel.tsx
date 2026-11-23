"use client";

import { useState } from "react";

import { failureEnvelope, messageResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { mensagemDeErro } from "./tipos";

import type { ChangeEvent } from "react";

import type { ImovelCompleto } from "./tipos";

const nomes = {
	termo_venda: "Termo de Venda",
	termo_locacao: "Termo de Locação",
	overlay: "Overlay",
	ficha_cadastral: "Ficha Cadastral",
	contrato: "Contrato",
	inteiro_teor: "Certidão de Inteiro Teor",
	outros: "Outros",
};

/**
 * Documents of a property: completeness, PDF upload by type and the attached files.
 *
 * @param props - Component props.
 * @param props.imovel - Property file.
 * @param props.onRefresh - Reloads the property after an upload.
 *
 * @returns The rendered element.
 */
export default function DocumentosImovel({
	imovel,
	onRefresh,
}: {
	imovel: ImovelCompleto;
	onRefresh: () => Promise<void>;
}) {
	const [tipo, setTipo] = useState("ficha_cadastral"),
		[busy, setBusy] = useState(false),
		[erro, setErro] = useState("");
	async function anexar(evento: ChangeEvent<HTMLInputElement>) {
		const file = evento.target.files?.[0];
		evento.target.value = "";
		if (!file) return;
		if (file.size > 10485760) {
			setErro("O limite é 10 MB por PDF.");
			return;
		}
		setBusy(true);
		setErro("");
		try {
			const resposta = await fetch(`/api/imoveis/${imovel.id}/documentos?tipo=${tipo}`, {
				method: "POST",
				headers: {
					"Content-Type": "application/pdf",
					"X-File-Name": encodeURIComponent(file.name),
				},
				body: file,
			});
			const falha = failureEnvelope.safeParse(await resposta.json());
			if (!resposta.ok)
				throw new Error((falha.success && falha.data.mensagem) || "Falha ao anexar documento.");
			await onRefresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	async function remover(id: string) {
		if (!window.confirm("Remover este documento?")) return;
		setBusy(true);
		setErro("");
		try {
			await enviarApi(`/documentos/${id}`, messageResponse, { method: "DELETE" });
			await onRefresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	const qualidade = imovel.qualidade_documental ?? { percentual: 0, aplicaveis: [] };
	return (
		<details className="crm-sheet crm-documents-collapsible">
			<summary>
				Documentos <span>{qualidade.percentual}% preenchido · ⌄</span>
			</summary>
			{!imovel.acesso_documentos ?
				<p className="crm-muted">Acesso reservado ao responsável e à gestão.</p>
			:	<>
					<div className="crm-doc-quality">
						<span>Qualidade documental</span>
						<strong>{qualidade.percentual}%</strong>
						<progress max="100" value={qualidade.percentual} />
						<small>
							Considera os documentos aplicáveis à modalidade, tipo e situação do imóvel.
						</small>
					</div>
					<div className="crm-document-list">
						{Object.entries(nomes)
							.filter(([tipo]) => qualidade.aplicaveis.includes(tipo))
							.map(([tipo, rotulo]) => {
								const documentosTipo = (imovel.documentos ?? []).filter(
									(documento) => documento.tipo === tipo,
								);
								return (
									<div key={tipo}>
										<h3>
											▤ {rotulo}{" "}
											{!qualidade.aplicaveis.includes(tipo) && (
												<small>Opcional neste contexto</small>
											)}
										</h3>
										{documentosTipo.length ?
											documentosTipo.map((documento) => (
												<div className="crm-document" key={documento.id}>
													{tipo === "contrato" && !imovel.pode_baixar_contrato ?
														<span>{documento.nome} · download pela gestão</span>
													:	<a href={`/api/documentos/${documento.id}`} download>
															{documento.nome} ↗
														</a>
													}
													<button
														disabled={busy}
														className="crm-text-button"
														aria-label={`Remover ${documento.nome}`}
														onClick={() => remover(documento.id)}
													>
														Remover
													</button>
												</div>
											))
										:	<span className="crm-empty-tag">Não informado</span>}
									</div>
								);
							})}
					</div>
					{(imovel.documentos ?? [])
						.filter((documento) => documento.tipo === "outros")
						.map((documento) => (
							<div className="crm-document" key={documento.id}>
								<a href={`/api/documentos/${documento.id}`} download>
									▤ {documento.nome} ↗
								</a>
								<button
									type="button"
									disabled={busy}
									className="crm-text-button"
									onClick={() => remover(documento.id)}
								>
									Remover
								</button>
							</div>
						))}
					<div className="crm-doc-upload">
						<label>
							Tipo de documento
							<select
								disabled={busy}
								value={tipo}
								onChange={(evento) => setTipo(evento.target.value)}
							>
								{Object.entries(nomes)
									.filter(([chave]) => qualidade.aplicaveis.includes(chave) || chave === "outros")
									.map(([chave, rotulo]) => (
										<option value={chave} key={chave}>
											{rotulo}
										</option>
									))}
							</select>
						</label>
						<label className="crm-secondary">
							{busy ? "Salvando…" : "Anexar PDF"}
							<input
								aria-label="Anexar PDF"
								type="file"
								accept="application/pdf,.pdf"
								disabled={busy}
								onChange={anexar}
							/>
						</label>
						<small>PDF · até 10 MB · máximo de 50 documentos</small>
					</div>
				</>
			}
			{erro && <p role="alert">{erro}</p>}
		</details>
	);
}
