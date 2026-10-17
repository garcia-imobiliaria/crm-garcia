"use client";

import { useState } from "react";

import {
	acknowledgement,
	CONTACT_DOCUMENT_MAX_BYTES,
	CONTACT_DOCUMENT_TYPES,
	contactDocumentCreatedResponse,
	contactDocumentListResponse,
} from "@crm/shared";

import { enviarApi, enviarArquivo } from "@/lib/api-client";

import { CATEGORIAS_DOCUMENTO } from "./AnexosNovoContato";
import { mensagemDeErro } from "./tipos";

import type { ContactDocumentRecord } from "@crm/shared";

const ehCategoria = (valor: string): valor is ContactDocumentRecord["tipo"] =>
	valor in CATEGORIAS_DOCUMENTO;

/**
 * Documents of a contact in a collapsible card: loaded when opened, with view, download and
 * delete; in edit mode also the upload form.
 *
 * @param props - Component props.
 * @param props.contatoId - Contact id.
 * @param props.onRefresh - Called after an upload or deletion (the history changes).
 * @param props.editar - Shows the upload form.
 *
 * @returns The rendered element.
 */
export default function DocumentosContato({
	contatoId,
	onRefresh = () => undefined,
	editar = false,
}: {
	contatoId: string;
	onRefresh?: () => void;
	editar?: boolean;
}) {
	const [documentos, setDocumentos] = useState<ContactDocumentRecord[]>([]),
		[carregado, setCarregado] = useState(false),
		[busy, setBusy] = useState(false),
		[erro, setErro] = useState(""),
		[tipo, setTipo] = useState<ContactDocumentRecord["tipo"]>("identidade"),
		[arquivo, setArquivo] = useState<File | null>(null);
	const url = `/contatos/${contatoId}/documentos`;
	async function carregar() {
		try {
			const resposta = await enviarApi(url, contactDocumentListResponse, { method: "GET" });
			setDocumentos(resposta?.dados ?? []);
			setCarregado(true);
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		}
	}
	async function enviar() {
		if (!arquivo) return;
		setBusy(true);
		setErro("");
		try {
			if (arquivo.size > CONTACT_DOCUMENT_MAX_BYTES)
				throw new Error("O limite é 10 MB por arquivo.");
			await enviarArquivo(
				`${url}?${new URLSearchParams({ tipo }).toString()}`,
				contactDocumentCreatedResponse,
				arquivo,
			);
			setArquivo(null);
			await carregar();
			onRefresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha, "Falha ao anexar."));
		} finally {
			setBusy(false);
		}
	}
	async function remover(documento: ContactDocumentRecord) {
		if (
			!window.confirm(
				"Excluir este documento do cadastro? A exclusão não remove cópias já baixadas ou backups anteriores.",
			)
		)
			return;
		setBusy(true);
		setErro("");
		try {
			await enviarApi(`${url}/${documento.id}`, acknowledgement, { method: "DELETE" });
			await carregar();
			onRefresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	return (
		<details
			className="crm-sheet crm-documents-collapsible"
			onToggle={(evento) => {
				if (evento.currentTarget.open && !carregado) void carregar();
			}}
		>
			<summary>
				<span>Documentos</span>{" "}
				<small>{carregado ? `${String(documentos.length)} anexos` : "Consultar"} · ⌄</small>
			</summary>
			{carregado && !documentos.length && <p className="crm-muted">Nenhum documento anexado.</p>}
			<div className="crm-contact-document-cards">
				{documentos.map((documento) => (
					<article key={documento.id}>
						<strong>{CATEGORIAS_DOCUMENTO[documento.tipo]}</strong>
						<small title={documento.nome}>{documento.nome}</small>
						<div className="crm-document-actions">
							<a
								href={`/api${url}/${documento.id}?visualizar=1`}
								target="_blank"
								rel="noopener noreferrer"
							>
								Visualizar ↗
							</a>
							<a href={`/api${url}/${documento.id}`} download>
								Baixar
							</a>
							<button
								type="button"
								className="crm-text-button"
								disabled={busy}
								onClick={() => void remover(documento)}
							>
								Excluir
							</button>
						</div>
					</article>
				))}
			</div>
			{editar && (
				<div className="crm-contact-document-form">
					<h3>Novo documento</h3>
					<label className="crm-field">
						Categoria
						<select
							value={tipo}
							onChange={(evento) => {
								if (ehCategoria(evento.target.value)) setTipo(evento.target.value);
							}}
						>
							{Object.entries(CATEGORIAS_DOCUMENTO).map(([valor, rotulo]) => (
								<option key={valor} value={valor}>
									{rotulo}
								</option>
							))}
						</select>
					</label>
					<label className="crm-secondary crm-file-button">
						{arquivo ? arquivo.name : "Adicionar Documento"}
						<input
							key={arquivo ? "selecionado" : "vazio"}
							aria-label="Adicionar Documento"
							type="file"
							accept={CONTACT_DOCUMENT_TYPES.join(",")}
							onChange={(evento) => setArquivo(evento.target.files?.[0] ?? null)}
							disabled={busy}
						/>
					</label>
					<small>PDF, JPEG, PNG ou WebP · até 10 MB · máximo de 50 anexos</small>
					<button
						type="button"
						className="crm-primary"
						onClick={() => void enviar()}
						disabled={busy || !arquivo}
					>
						{busy ? "Processando…" : "Anexar documento"}
					</button>
				</div>
			)}
			{erro && (
				<p role="alert" className="crm-notice">
					{erro}
				</p>
			)}
		</details>
	);
}
