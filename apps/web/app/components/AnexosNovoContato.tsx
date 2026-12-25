"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { CONTACT_DOCUMENT_TYPES, CONTACT_PHOTO_TYPES } from "@crm/shared";

import { recusaFoto, separarDocumentos } from "@/lib/contato";

import EnquadrarFotoContato from "./EnquadrarFotoContato";

import type { Dispatch, SetStateAction } from "react";

import type { ContactDocumentRecord } from "@crm/shared";

import type { DocumentoRecusado } from "@/lib/contato";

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

const ehCategoria = (valor: string): valor is ContactDocumentRecord["tipo"] =>
	valor in CATEGORIAS_DOCUMENTO;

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
			criadas.forEach((url) => {
				URL.revokeObjectURL(url);
			});
		};
	}, []);
	const urlDe = (arquivo: File) => {
		const url = URL.createObjectURL(arquivo);
		urls.current.push(url);
		return url;
	};
	const atual = preview || fotoAtual;
	return (
		<section className="crm-contact-section">
			{recorte && (
				<EnquadrarFotoContato
					imagem={recorte}
					onCancelar={() => setRecorte("")}
					onConfirmar={(arquivoEnquadrado) => {
						setFoto(arquivoEnquadrado);
						setPreview(urlDe(arquivoEnquadrado));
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
						onChange={(evento) => {
							const arquivo = evento.target.files?.[0];
							evento.target.value = "";
							if (!arquivo) return;
							const recusa = recusaFoto(arquivo);
							setErro(recusa ?? "");
							if (recusa) return;
							setRecorte(urlDe(arquivo));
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
		[recusados, setRecusados] = useState<DocumentoRecusado[]>([]);
	return (
		<section className="crm-contact-section">
			<h3>Documentos</h3>
			<div className="crm-form-grid">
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
								{valor === "outros" ? "Outros" : rotulo}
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
						onChange={(evento) => {
							const novos = [...(evento.target.files ?? [])];
							evento.target.value = "";
							const { aceitos, recusados } = separarDocumentos(novos, arquivos.length);
							setRecusados(recusados);
							setArquivos((atual) => [...atual, ...aceitos.map((arquivo) => ({ arquivo, tipo }))]);
						}}
					/>
				</label>
			</div>
			<ul className="crm-person-links">
				{arquivos.map((anexo, posicao) => (
					<li key={`${anexo.arquivo.name}-${String(posicao)}`}>
						{anexo.arquivo.name}
						<span>{CATEGORIAS_DOCUMENTO[anexo.tipo]}</span>
						<button
							type="button"
							className="crm-text-button"
							aria-label={`Remover ${anexo.arquivo.name}`}
							onClick={() =>
								setArquivos((atual) => atual.filter((_, posicaoAnexo) => posicaoAnexo !== posicao))
							}
						>
							Remover
						</button>
					</li>
				))}
			</ul>
			<small>Os documentos serão enviados ao salvar o contato.</small>
			{recusados.length > 0 && (
				<div className="crm-error-banner" role="alert">
					Arquivos não adicionados:
					<ul>
						{recusados.map((recusado, posicao) => (
							<li key={`${recusado.nome}-${String(posicao)}`}>
								{recusado.nome}: {recusado.motivo}
							</li>
						))}
					</ul>
				</div>
			)}
		</section>
	);
}
