"use client";
import { useId, useState } from "react";
import type { AgreementKind } from "@crm/shared";

const MODELOS = {
	administracao: "Administração · Locação",
	fiador: "Locação · Fiador",
	seguro: "Locação · Seguro-fiança (LOFT)",
	caucao: "Locação · Caução",
	venda: "Venda · Herdeiros",
} as const;

/** Arquivo de cada modelo, como o painel o baixa. */
const ARQUIVOS: Record<keyof typeof MODELOS, string> = {
	administracao: "Contrato base - Administração.docx",
	fiador: "Contrato base - Locação fiador.docx",
	seguro: "Contrato base - Locação seguro-fiança.docx",
	caucao: "Contrato base - Locação caução.docx",
	venda: "Contrato base - Venda herdeiros.docx",
};

/**
 * Inline selection and download of editable base models without registry data.
 *
 * @param props - Component props.
 * @param props.modalidade - Modality being listed; limits the models offered.
 *
 * @returns The rendered element.
 */
export default function DownloadContratoBase({
	modalidade,
}: {
	modalidade: AgreementKind | undefined;
}) {
	const selectId = useId();
	const [modelo, setModelo] = useState<keyof typeof MODELOS>(
			modalidade === "venda" ? "venda" : "fiador",
		),
		[erro, setErro] = useState(""),
		[baixando, setBaixando] = useState(false);
	async function baixar() {
		setErro("");
		setBaixando(true);
		try {
			const q = new URLSearchParams(
				modelo === "administracao"
					? { modalidade: "locacao", tipo: "administracao" }
					: modelo === "venda"
						? { modalidade: "venda" }
						: { modalidade: "locacao", garantia: modelo },
			);
			const r = await fetch(`/api/contratos/modelo-base?${q.toString()}`);
			if (!r.ok) {
				const j: unknown = await r.json();
				throw new Error(
					typeof j === "object" && j !== null && "mensagem" in j && typeof j.mensagem === "string"
						? j.mensagem
						: "Não foi possível baixar o modelo.",
				);
			}
			const url = URL.createObjectURL(await r.blob());
			const a = document.createElement("a");
			a.href = url;
			a.download = ARQUIVOS[modelo];
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => {
				URL.revokeObjectURL(url);
			}, 60000);
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Não foi possível baixar o modelo.");
		} finally {
			setBaixando(false);
		}
	}
	return (
		<div className="crm-base-download">
			<label htmlFor={selectId}>Contrato base</label>
			<div className="crm-base-download-controls">
				<select
					id={selectId}
					value={modelo}
					disabled={baixando}
					onChange={(e) => {
						const v = (Object.keys(MODELOS) as (keyof typeof MODELOS)[]).find(
							(k) => k === e.target.value,
						);
						if (v) setModelo(v);
					}}
				>
					{(Object.entries(MODELOS) as [keyof typeof MODELOS, string][])
						.filter(([k]) => (k === "venda" ? modalidade !== "locacao" : modalidade !== "venda"))
						.map(([k, n]) => (
							<option key={k} value={k}>
								{n}
							</option>
						))}
				</select>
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
