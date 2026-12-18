"use client";

import { useId, useState } from "react";

import type { AgreementKind } from "@crm/shared";

/** Documentos base: o que cada um é, a modalidade em que aparece e o nome do arquivo baixado. */
const MODELOS = [
	{
		id: "fiador",
		rotulo: "Locação · Fiador",
		modalidade: "locacao",
		arquivo: "Contrato base - Locação fiador",
	},
	{
		id: "seguro",
		rotulo: "Locação · Seguro-fiança (LOFT)",
		modalidade: "locacao",
		arquivo: "Contrato base - Locação seguro-fiança",
	},
	{
		id: "caucao",
		rotulo: "Locação · Caução",
		modalidade: "locacao",
		arquivo: "Contrato base - Locação caução",
	},
	{
		id: "administracao",
		rotulo: "Administração · Locação",
		modalidade: "locacao",
		arquivo: "Contrato base - Administração",
	},
	{
		id: "ficha_locacao",
		rotulo: "Ficha de cadastro · Locatário ou fiador",
		modalidade: "locacao",
		arquivo: "Ficha de cadastro de locação",
		cadastro: true,
	},
	{
		id: "venda",
		rotulo: "Venda · Herdeiros",
		modalidade: "venda",
		arquivo: "Contrato base - Venda herdeiros",
	},
	{
		id: "autorizacao_venda",
		rotulo: "Autorização de venda",
		modalidade: "venda",
		arquivo: "Autorização de venda",
		cadastro: true,
	},
] as const;

/**
 * Inline selection and download of the editable base documents (contracts, authorization and
 * registration form) without registry data. Contracts come in Word; the registration documents
 * also in PDF.
 *
 * @param props - Component props.
 * @param props.modalidade - Modality being listed; limits the documents offered.
 *
 * @returns The rendered element.
 */
export default function DownloadContratoBase({
	modalidade,
}: {
	modalidade: AgreementKind | undefined;
}) {
	const selectId = useId();
	const [escolha, setEscolha] = useState(modalidade === "venda" ? "venda" : "fiador"),
		[formato, setFormato] = useState<"docx" | "pdf">("docx"),
		[erro, setErro] = useState(""),
		[baixando, setBaixando] = useState(false);
	const opcoes = MODELOS.filter((opcao) => !modalidade || opcao.modalidade === modalidade);
	const modelo = opcoes.find((opcao) => opcao.id === escolha) ?? opcoes.at(0);
	const comFormato = modelo !== undefined && "cadastro" in modelo;
	const extensao = comFormato ? formato : "docx";
	async function baixar() {
		if (!modelo) return;
		setErro("");
		setBaixando(true);
		try {
			const consulta = new URLSearchParams({ modalidade: modelo.modalidade });
			if (modelo.id === "administracao" || "cadastro" in modelo) consulta.set("tipo", modelo.id);
			else if (modelo.modalidade === "locacao") consulta.set("garantia", modelo.id);
			if ("cadastro" in modelo) consulta.set("formato", extensao);
			const resposta = await fetch(`/api/contratos/modelo-base?${consulta.toString()}`);
			if (!resposta.ok) {
				const conteudo: unknown = await resposta.json();
				throw new Error(
					(
						typeof conteudo === "object" &&
							conteudo !== null &&
							"mensagem" in conteudo &&
							typeof conteudo.mensagem === "string"
					) ?
						conteudo.mensagem
					:	"Não foi possível baixar o documento.",
				);
			}
			const url = URL.createObjectURL(await resposta.blob());
			const link = document.createElement("a");
			link.href = url;
			link.download = `${modelo.arquivo}.${extensao}`;
			document.body.appendChild(link);
			link.click();
			link.remove();
			setTimeout(() => {
				URL.revokeObjectURL(url);
			}, 60000);
		} catch (falha) {
			setErro(falha instanceof Error ? falha.message : "Não foi possível baixar o documento.");
		} finally {
			setBaixando(false);
		}
	}
	if (!modelo) return null;
	return (
		<div className="crm-base-download">
			<label htmlFor={selectId}>Download de documentos base</label>
			<div className="crm-base-download-controls">
				<select
					id={selectId}
					value={modelo.id}
					disabled={baixando}
					onChange={(evento) => {
						setEscolha(evento.target.value);
						setErro("");
					}}
				>
					{opcoes.map((opcao) => (
						<option key={opcao.id} value={opcao.id}>
							{opcao.rotulo}
						</option>
					))}
				</select>
				{comFormato && (
					<select
						aria-label="Formato do documento base"
						value={formato}
						disabled={baixando}
						onChange={(evento) => {
							setFormato(evento.target.value === "pdf" ? "pdf" : "docx");
							setErro("");
						}}
					>
						<option value="docx">Word</option>
						<option value="pdf">PDF</option>
					</select>
				)}
				<button
					className="crm-primary"
					type="button"
					disabled={baixando}
					onClick={() => void baixar()}
				>
					{baixando ? "Preparando…" : "Download"}
				</button>
			</div>
			{erro && (
				<p role="alert" className="crm-error-banner">
					{erro}
				</p>
			)}
		</div>
	);
}
