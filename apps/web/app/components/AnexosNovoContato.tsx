"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import {
	CONTACT_DOCUMENT_MAX_BYTES,
	CONTACT_DOCUMENT_TYPES,
	CONTACT_DOCUMENTS_MAX,
	CONTACT_PHOTO_MAX_BYTES,
	CONTACT_PHOTO_TYPES,
} from "@crm/shared";

import EnquadrarFotoContato from "./EnquadrarFotoContato";

import type { Dispatch, SetStateAction } from "react";

import type { ContactDocumentRecord } from "@crm/shared";

/** Document chosen before the contact exists; it is sent after the contact is saved. */
export interface DocumentoPendente {
	arquivo: File;
	tipo: ContactDocumentRecord["tipo"];
}

/** Names of the document categories, as the panel shows them. */
export const CATEGORIAS_DOCUMENTO: Record<ContactDocumentRecord["tipo"], string> = {
	identidade: "RG / CNH",
	residencia: "Comprovante de residência",
	renda: "Comprovante de renda",
	outros: "Outros documentos",
};

const ehCategoria = (v: string): v is ContactDocumentRecord["tipo"] => v in CATEGORIAS_DOCUMENTO;
const aceita = (tipos: readonly string[], arquivo: File) => tipos.includes(arquivo.type);

/**
 * Photo of the contact: a 3:4 picker that opens the framing dialog. The framed photo is only
 * sent when the contact is saved; removing marks the current photo for deletion.
 *
 * @param props - Component props.
 * @param props.setFoto - Receives the framed photo, or null when removed.
 * @param props.fotoAtual - URL of the saved photo, if any.
 * @param props.onRemoverFoto - Marks the saved photo for deletion.
 *
 * @returns The rendered element.
 */
export function FotoContatoCampo({
	setFoto,
	fotoAtual,
	onRemoverFoto,
}: {
	setFoto: (foto: File | null) => void;
	fotoAtual: string | null;
	onRemoverFoto: () => void;
}) {
	const [recorte, setRecorte] = useState(""),
		[preview, setPreview] = useState(""),
		[erro, setErro] = useState("");
	// URLs temporárias são recursos do navegador: liberadas ao desmontar.
	const urls = useRef<string[]>([]);
	useEffect(() => {
		const criadas = urls.current;
		return () => {
			criadas.forEach((u) => {
				URL.revokeObjectURL(u);
			});
		};
	}, []);
	const urlDe = (arquivo: File) => {
		const u = URL.createObjectURL(arquivo);
		urls.current.push(u);
		return u;
	};
	const atual = preview || fotoAtual;
	return (
		<section className="crm-contact-section">
			{recorte && (
				<EnquadrarFotoContato
					imagem={recorte}
					onCancelar={() => setRecorte("")}
					onConfirmar={(f) => {
						setFoto(f);
						setPreview(urlDe(f));
						setRecorte("");
					}}
				/>
			)}
			<div className="crm-photo-contact">
				<label className="crm-photo-pick" title="Selecionar ou trocar foto">
					{atual ?
						<Image unoptimized src={atual} alt="Foto do contato" width={90} height={120} />
					:	<span aria-hidden="true">＋</span>}
					<b aria-hidden="true">✎</b>
					<input
						aria-label="Foto do contato"
						type="file"
						accept={CONTACT_PHOTO_TYPES.join(",")}
						onChange={(e) => {
							const f = e.target.files?.[0];
							e.target.value = "";
							if (!f) return;
							if (f.size > CONTACT_PHOTO_MAX_BYTES || !aceita(CONTACT_PHOTO_TYPES, f)) {
								setErro("Foto: use JPEG, PNG ou WebP de até 2 MB.");
								return;
							}
							setErro("");
							setRecorte(urlDe(f));
						}}
					/>
				</label>
				{atual && (
					<button
						type="button"
						className="crm-text-button"
						onClick={() => {
							setFoto(null);
							setPreview("");
							onRemoverFoto();
						}}
					>
						Remover foto
					</button>
				)}
			</div>
			{erro && (
				<p className="crm-error-banner" role="alert">
					{erro}
				</p>
			)}
		</section>
	);
}

/**
 * Documents chosen while creating a contact: category, files and the list to send on save.
 *
 * @param props - Component props.
 * @param props.arquivos - Documents waiting to be sent.
 * @param props.setArquivos - Updates the waiting documents.
 *
 * @returns The rendered element.
 */
export function DocumentosPendentes({
	arquivos,
	setArquivos,
}: {
	arquivos: DocumentoPendente[];
	setArquivos: Dispatch<SetStateAction<DocumentoPendente[]>>;
}) {
	const [tipo, setTipo] = useState<ContactDocumentRecord["tipo"]>("identidade"),
		[erro, setErro] = useState("");
	return (
		<section className="crm-contact-section">
			<h3>Documentos</h3>
			<div className="crm-form-grid">
				<label className="crm-field">
					Categoria
					<select
						value={tipo}
						onChange={(e) => {
							if (ehCategoria(e.target.value)) setTipo(e.target.value);
						}}
					>
						{Object.entries(CATEGORIAS_DOCUMENTO).map(([v, n]) => (
							<option key={v} value={v}>
								{v === "outros" ? "Outros" : n}
							</option>
						))}
					</select>
				</label>
				<label className="crm-secondary crm-file-button">
					Adicionar Documento
					<input
						type="file"
						multiple
						accept={CONTACT_DOCUMENT_TYPES.join(",")}
						onChange={(e) => {
							const novos = [...(e.target.files ?? [])];
							e.target.value = "";
							if (
								arquivos.length + novos.length > CONTACT_DOCUMENTS_MAX ||
								novos.some(
									(f) => f.size > CONTACT_DOCUMENT_MAX_BYTES || !aceita(CONTACT_DOCUMENT_TYPES, f),
								)
							) {
								setErro("Envie até 50 arquivos PDF ou imagens, de até 10 MB cada.");
								return;
							}
							setErro("");
							setArquivos((a) => [...a, ...novos.map((arquivo) => ({ arquivo, tipo }))]);
						}}
					/>
				</label>
			</div>
			<ul className="crm-person-links">
				{arquivos.map((d, i) => (
					<li key={`${d.arquivo.name}-${String(i)}`}>
						{d.arquivo.name}
						<span>{CATEGORIAS_DOCUMENTO[d.tipo]}</span>
						<button
							type="button"
							className="crm-text-button"
							aria-label={`Remover ${d.arquivo.name}`}
							onClick={() => setArquivos((a) => a.filter((_, j) => j !== i))}
						>
							Remover
						</button>
					</li>
				))}
			</ul>
			<small>Os documentos serão enviados ao salvar o contato.</small>
			{erro && (
				<p className="crm-error-banner" role="alert">
					{erro}
				</p>
			)}
		</section>
	);
}
