"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { agreementDetailResponse, agreementFileResponse } from "@crm/shared";

import { enviarApi, enviarArquivo } from "@/lib/api-client";

import DownloadDocumento from "./DownloadDocumento";
import { mensagemDeErro } from "./tipos";

import type { AgreementDetail, AgreementDocumentCategory, AgreementFile } from "@crm/shared";

const nomes: Record<AgreementDocumentCategory, string> = {
	contrato: "Contrato",
	administracao: "Contrato ADM",
	vistoria_entrada: "Vistoria de entrada",
	vistoria_saida: "Vistoria de saída",
};

/**
 * Current attachment or generated model, with downloads bound to that same version.
 *
 * @param props - Component props.
 * @param props.c - Contract.
 * @param props.categoria - Document category.
 * @param props.arquivo - Current attachment of the category, if any.
 * @param props.baseVistoria - Blank inspection checklist instead of an attachment.
 *
 * @returns The rendered element.
 */
function Arquivos({
	c,
	categoria,
	arquivo,
	baseVistoria = false,
}: {
	c: AgreementDetail;
	categoria: AgreementDocumentCategory;
	arquivo?: AgreementFile;
	baseVistoria?: boolean;
}) {
	const vistoria = categoria.startsWith("vistoria_");
	const nome = baseVistoria ? "Vistoria base" : nomes[categoria];
	if (vistoria && !baseVistoria && !arquivo) return <p>Anexe documento</p>;
	const consulta = categoria === "administracao" ? "?tipo=administracao" : "";
	const base = `/api/contratos/${c.id}`;
	const pdf = arquivo?.mime === "application/pdf";
	const download =
		arquivo ? `${base}/documentos/${arquivo.id}`
		: vistoria ? `${base}/vistoria`
		: `${base}/baixar`;
	const visualizar =
		arquivo ? `/contratos/${c.id}/visualizar?arquivo=${arquivo.id}`
		: vistoria ? `${download}/pdf?visualizar=1`
		: `/contratos/${c.id}/visualizar${consulta}`;
	if (
		!arquivo &&
		((categoria === "contrato" && c.dados.externo) ||
			(categoria === "administracao" && !c.dados.com_administracao))
	)
		return <p>Documento não disponível.</p>;
	return (
		<div className="crm-contract-files">
			<a
				href={visualizar}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={
					categoria === "contrato" ? `Visualizar PDF de ${c.titulo}`
					: categoria === "administracao" ?
						`Visualizar administração de ${c.titulo}`
					:	`Visualizar ${nome}`
				}
			>
				◉ Visualizar
			</a>
			{!pdf && (
				<DownloadDocumento
					href={arquivo ? download : `${download}/${vistoria ? "xlsx" : "docx"}${consulta}`}
					nome={nome}
					formato={vistoria && !arquivo ? "xlsx" : "docx"}
					rotulo={
						!vistoria ?
							`Baixar Word ${categoria === "administracao" ? "da administração de" : "de"} ${c.titulo}`
						:	undefined
					}
				>
					Download {vistoria && !arquivo ? "Excel" : "Word"}
				</DownloadDocumento>
			)}
			<DownloadDocumento
				href={arquivo ? `${download}${pdf ? "" : "?formato=pdf"}` : `${download}/pdf${consulta}`}
				nome={nome}
				formato="pdf"
			>
				Download PDF
			</DownloadDocumento>
		</div>
	);
}

/**
 * Independent contract/administration/inspection attachments, preserving earlier files.
 *
 * @param props - Component props.
 * @param props.contrato - Contract.
 * @param props.gestor - Management: downloads and attaches.
 * @param props.onChange - Receives the contract after an attachment.
 *
 * @returns The rendered element.
 */
export default function DocumentosContrato({
	contrato,
	gestor,
	onChange,
}: {
	contrato: AgreementDetail;
	gestor: boolean;
	onChange: (c: AgreementDetail) => void;
}) {
	const [categoria, setCategoria] = useState<AgreementDocumentCategory>("contrato");
	const [arquivo, setArquivo] = useState<File | null>(null),
		[busy, setBusy] = useState(false),
		[erro, setErro] = useState(""),
		[sucesso, setSucesso] = useState("");
	const input = useRef<HTMLInputElement>(null);
	const venda = contrato.dados.modalidade === "venda";
	const categorias = (Object.keys(nomes) as AgreementDocumentCategory[]).filter(
		(categoriaDocumento) => !venda || categoriaDocumento === "contrato",
	);
	const atual = (categoriaDocumento: AgreementDocumentCategory) =>
		contrato.arquivos.find(
			(anexo) =>
				anexo.categoria === categoriaDocumento &&
				(categoriaDocumento !== "contrato" ||
					contrato.dados.externo ||
					anexo.versao === contrato.versao),
		);
	const links = (categoriaDocumento: AgreementDocumentCategory) =>
		gestor ?
			<Arquivos c={contrato} categoria={categoriaDocumento} arquivo={atual(categoriaDocumento)} />
		:	<p>Downloads disponíveis para a gestão.</p>;
	async function anexar() {
		if (!arquivo || busy) return;
		setBusy(true);
		setErro("");
		setSucesso("");
		try {
			await enviarArquivo(
				`/contratos/${contrato.id}/documentos?categoria=${categoria}`,
				agreementFileResponse,
				arquivo,
			);
			const resposta = await enviarApi(`/contratos/${contrato.id}`, agreementDetailResponse, {
				method: "GET",
			});
			if (resposta) onChange(resposta.dados);
			setArquivo(null);
			if (input.current) input.current.value = "";
			setSucesso("Documento atualizado. O anterior continua no histórico.");
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			<div className="crm-agreement-minicards crm-document-grid">
				<article>
					<h3>Contrato</h3>
					{links("contrato")}
				</article>
				{!venda && (
					<article>
						<h3>Contrato ADM</h3>
						{links("administracao")}
					</article>
				)}
				{!venda && (
					<div className="crm-inspection-document">
						{gestor && (
							<div className="crm-inspection-document-toolbar">
								<Link
									className="crm-link"
									href={`/contratos?modalidade=${contrato.dados.modalidade}&contrato=${contrato.id}&vistoria=1`}
								>
									Adicionar características
								</Link>
							</div>
						)}
						<article className="crm-inspection-columns">
							<div>
								<h3>Vistoria base</h3>
								{gestor ?
									<Arquivos c={contrato} categoria="vistoria_entrada" baseVistoria />
								:	<p>Downloads disponíveis para a gestão.</p>}
							</div>
							{(["vistoria_entrada", "vistoria_saida"] as const).map((categoriaDocumento) => (
								<div key={categoriaDocumento}>
									<h3>{nomes[categoriaDocumento]}</h3>
									{links(categoriaDocumento)}
								</div>
							))}
						</article>
					</div>
				)}
			</div>
			{gestor && (
				<fieldset disabled={busy} className="crm-document-upload">
					<legend>Adicionar documento</legend>
					<label className="crm-field">
						Tipo de documento
						<select
							value={categoria}
							onChange={(evento) => setCategoria(evento.target.value as AgreementDocumentCategory)}
						>
							{categorias.map((categoriaDocumento) => (
								<option key={categoriaDocumento} value={categoriaDocumento}>
									{nomes[categoriaDocumento]}
								</option>
							))}
						</select>
					</label>
					<label className="crm-secondary crm-file-button">
						Selecionar PDF ou Word
						<input
							ref={input}
							type="file"
							accept=".pdf,.docx"
							onChange={(evento) => {
								const arquivoEscolhido = evento.target.files?.[0];
								setErro("");
								setSucesso("");
								if (
									arquivoEscolhido &&
									(arquivoEscolhido.size > 10485760 ||
										!/\.(pdf|docx)$/i.test(arquivoEscolhido.name))
								) {
									setArquivo(null);
									setErro("Selecione PDF ou Word de até 10 MB.");
									return;
								}
								setArquivo(arquivoEscolhido ?? null);
							}}
						/>
					</label>
					<button
						type="button"
						className="crm-primary"
						disabled={!arquivo || busy}
						onClick={() => void anexar()}
					>
						{busy ? "Enviando…" : "Adicionar documento"}
					</button>
					{arquivo && <p>{arquivo.name}</p>}
					{erro && (
						<p role="alert" className="crm-field-error">
							{erro}
						</p>
					)}
					{sucesso && <p role="status">{sucesso}</p>}
				</fieldset>
			)}
		</>
	);
}
