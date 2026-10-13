"use client";
import type { ImovelCompleto } from "./tipos";
import { mensagemDeErro } from "./tipos";
import { useState, type ChangeEvent } from "react";
import { enviarApi } from "@/lib/api-client";
import { failureEnvelope, messageResponse } from "@crm/shared";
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
	async function anexar(e: ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		if (file.size > 10485760) {
			setErro("O limite é 10 MB por PDF.");
			return;
		}
		setBusy(true);
		setErro("");
		try {
			const r = await fetch(`/api/imoveis/${imovel.id}/documentos?tipo=${tipo}`, {
				method: "POST",
				headers: {
					"Content-Type": "application/pdf",
					"X-File-Name": encodeURIComponent(file.name),
				},
				body: file,
			});
			const falha = failureEnvelope.safeParse(await r.json());
			if (!r.ok)
				throw Error((falha.success && falha.data.mensagem) || "Falha ao anexar documento.");
			await onRefresh();
		} catch (e) {
			setErro(mensagemDeErro(e));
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
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	const q = imovel.qualidade_documental ?? { percentual: 0, aplicaveis: [] };
	return (
		<details className="crm-sheet crm-documents-collapsible">
			<summary>
				Documentos <span>{q.percentual}% preenchido · ⌄</span>
			</summary>
			{!imovel.acesso_documentos ? (
				<p className="crm-muted">Acesso reservado ao responsável e à gestão.</p>
			) : (
				<>
					<div className="crm-doc-quality">
						<span>Qualidade documental</span>
						<strong>{q.percentual}%</strong>
						<progress max="100" value={q.percentual} />
						<small>
							Considera os documentos aplicáveis à modalidade, tipo e situação do imóvel.
						</small>
					</div>
					<div className="crm-document-list">
						{Object.entries(nomes)
							.filter(([t]) => q.aplicaveis.includes(t))
							.map(([t, n]) => {
								const docs = (imovel.documentos ?? []).filter((d) => d.tipo === t);
								return (
									<div key={t}>
										<h3>
											▤ {n} {!q.aplicaveis.includes(t) && <small>Opcional neste contexto</small>}
										</h3>
										{docs.length ? (
											docs.map((d) => (
												<div className="crm-document" key={d.id}>
													{t === "contrato" && !imovel.pode_baixar_contrato ? (
														<span>{d.nome} · download pela gestão</span>
													) : (
														<a href={`/api/documentos/${d.id}`} download>
															{d.nome} ↗
														</a>
													)}
													<button
														disabled={busy}
														className="crm-text-button"
														aria-label={`Remover ${d.nome}`}
														onClick={() => remover(d.id)}
													>
														Remover
													</button>
												</div>
											))
										) : (
											<span className="crm-empty-tag">Não informado</span>
										)}
									</div>
								);
							})}
					</div>
					{(imovel.documentos ?? [])
						.filter((d) => d.tipo === "outros")
						.map((d) => (
							<div className="crm-document" key={d.id}>
								<a href={`/api/documentos/${d.id}`} download>
									▤ {d.nome} ↗
								</a>
								<button
									type="button"
									disabled={busy}
									className="crm-text-button"
									onClick={() => remover(d.id)}
								>
									Remover
								</button>
							</div>
						))}
					<div className="crm-doc-upload">
						<label>
							Tipo de documento
							<select disabled={busy} value={tipo} onChange={(e) => setTipo(e.target.value)}>
								{Object.entries(nomes)
									.filter(([k]) => q.aplicaveis.includes(k) || k === "outros")
									.map(([k, n]) => (
										<option value={k} key={k}>
											{n}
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
			)}
			{erro && <p role="alert">{erro}</p>}
		</details>
	);
}
