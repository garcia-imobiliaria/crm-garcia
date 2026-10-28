"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import {
	agreementDetailResponse,
	agreementFileResponse,
	type AgreementDetail,
	type AgreementFile,
	type AgreementDocumentCategory,
} from "@crm/shared";
import { enviarApi, enviarArquivo } from "@/lib/api-client";
import DownloadDocumento from "./DownloadDocumento";
import DownloadContratoBase from "./DownloadContratoBase";
import { mensagemDeErro } from "./tipos";

const nomes: Record<AgreementDocumentCategory, string> = {
	contrato: "Contrato",
	administracao: "Contrato ADM",
	vistoria_entrada: "Vistoria de entrada",
	vistoria_saida: "Vistoria de saída",
};

/** Current attachment or generated model, with downloads bound to that same version. */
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
	const q = categoria === "administracao" ? "?tipo=administracao" : "";
	const base = `/api/contratos/${c.id}`;
	const pdf = arquivo?.mime === "application/pdf";
	const download = arquivo
		? `${base}/documentos/${arquivo.id}`
		: vistoria
			? `${base}/vistoria`
			: `${base}/baixar`;
	const visualizar = arquivo
		? `/contratos/${c.id}/visualizar?arquivo=${arquivo.id}`
		: vistoria
			? `${download}/pdf?visualizar=1`
			: `/contratos/${c.id}/visualizar${q}`;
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
				aria-label={`Visualizar ${nome}`}
			>
				◉ Visualizar
			</a>
			{!pdf && (
				<DownloadDocumento
					href={arquivo ? download : `${download}/${vistoria ? "xlsx" : "docx"}${q}`}
					nome={nome}
					formato={vistoria && !arquivo ? "xlsx" : "docx"}
					rotulo={
						!vistoria
							? `Baixar Word ${categoria === "administracao" ? "da administração de" : "de"} ${c.titulo}`
							: undefined
					}
				>
					Download {vistoria && !arquivo ? "Excel" : "Word"}
				</DownloadDocumento>
			)}
			<DownloadDocumento
				href={arquivo ? `${download}${pdf ? "" : "?formato=pdf"}` : `${download}/pdf${q}`}
				nome={nome}
				formato="pdf"
			>
				Download PDF
			</DownloadDocumento>
		</div>
	);
}

/** Independent contract/administration/inspection attachments, preserving earlier files. */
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
	const [busy, setBusy] = useState(false),
		[erro, setErro] = useState(""),
		[sucesso, setSucesso] = useState("");
	const input = useRef<HTMLInputElement>(null);
	const venda = contrato.dados.modalidade === "venda";
	const categorias = (Object.keys(nomes) as AgreementDocumentCategory[]).filter(
		(k) => !venda || k === "contrato",
	);
	const atual = (k: AgreementDocumentCategory) =>
		contrato.arquivos.find(
			(a) =>
				a.categoria === k &&
				(k !== "contrato" || contrato.dados.externo || a.versao === contrato.versao),
		);
	const links = (k: AgreementDocumentCategory) =>
		gestor ? (
			<>
				<Arquivos c={contrato} categoria={k} arquivo={atual(k)} />
				{atual(k) && (
					<button
						type="button"
						className="crm-text-button crm-document-delete"
						disabled={busy}
						onClick={() => {
							const arquivo = atual(k);
							if (arquivo) void excluir(arquivo);
						}}
						aria-label={`Excluir ${nomes[k]}`}
					>
						Excluir 🗑
					</button>
				)}
			</>
		) : (
			<p>Downloads disponíveis para a gestão.</p>
		);
	async function anexar(arquivo: File) {
		if (busy) return;
		setBusy(true);
		setErro("");
		setSucesso("");
		try {
			await enviarArquivo(
				`/contratos/${contrato.id}/documentos?categoria=${categoria}`,
				agreementFileResponse,
				arquivo,
			);
			const r = await enviarApi(`/contratos/${contrato.id}`, agreementDetailResponse, {
				method: "GET",
			});
			if (r) onChange(r.dados);

			setSucesso("Documento atualizado. O anterior continua no histórico.");
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			if (input.current) input.current.value = "";
			setBusy(false);
		}
	}
	async function excluir(arquivo: AgreementFile) {
		if (
			busy ||
			!window.confirm(
				`Excluir “${arquivo.nome}”? Este arquivo será removido. Se houver uma versão anterior, ela voltará a ser exibida.`,
			)
		)
			return;
		setBusy(true);
		setErro("");
		setSucesso("");
		try {
			await enviarApi(
				`/contratos/${contrato.id}/documentos/${arquivo.id}?confirmar=true`,
				agreementFileResponse,
				{ method: "DELETE" },
			);
			const r = await enviarApi(`/contratos/${contrato.id}`, agreementDetailResponse, {
				method: "GET",
			});
			if (r) onChange(r.dados);
			setSucesso("Documento excluído.");
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			{gestor && contrato.dados.modalidade !== "temporada" && (
				<div className="crm-document-models">
					<DownloadContratoBase modalidade={contrato.dados.modalidade} />
				</div>
			)}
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
								{gestor ? (
									<Arquivos c={contrato} categoria="vistoria_entrada" baseVistoria />
								) : (
									<p>Downloads disponíveis para a gestão.</p>
								)}
							</div>
							{(["vistoria_entrada", "vistoria_saida"] as const).map((k) => (
								<div key={k}>
									<h3>{nomes[k]}</h3>
									{links(k)}
								</div>
							))}
						</article>
					</div>
				)}
			</div>
			{gestor && contrato.arquivos.some((a) => atual(a.categoria)?.id !== a.id) && (
				<details className="crm-document-history">
					<summary>Documentos anteriores</summary>
					{contrato.arquivos
						.filter((a) => atual(a.categoria)?.id !== a.id)
						.map((a) => (
							<div key={a.id}>
								<span>{a.nome}</span>
								<button
									type="button"
									className="crm-text-button crm-document-delete"
									disabled={busy}
									onClick={() => void excluir(a)}
								>
									Excluir {a.nome}
								</button>
							</div>
						))}
				</details>
			)}
			{gestor && (
				<fieldset disabled={busy} className="crm-document-upload">
					<legend>Adicionar documento</legend>
					<label className="crm-field">
						Tipo de documento
						<select
							value={categoria}
							onChange={(e) => setCategoria(e.target.value as AgreementDocumentCategory)}
						>
							{categorias.map((k) => (
								<option key={k} value={k}>
									{nomes[k]}
								</option>
							))}
						</select>
					</label>
					<button
						type="button"
						className="crm-primary"
						disabled={busy}
						onClick={() => input.current?.click()}
					>
						{busy ? "Enviando…" : "Adicionar documento"}
					</button>
					<label className="sr-only">
						Adicionar documento (PDF ou Word)
						<input
							ref={input}
							type="file"
							accept=".pdf,.docx"
							onChange={(e) => {
								const f = e.target.files?.[0];
								setErro("");
								setSucesso("");
								if (f && (f.size > 10485760 || !/\.(pdf|docx)$/i.test(f.name))) {
									setErro("Selecione PDF ou Word de até 10 MB.");
									return;
								}
								if (f) void anexar(f);
							}}
						/>
					</label>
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
