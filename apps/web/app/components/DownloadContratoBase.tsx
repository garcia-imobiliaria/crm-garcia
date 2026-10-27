"use client";

import { useEffect, useRef, useState } from "react";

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
 * Download of the editable base models (Word with red fields, no registry data). The menu closes
 * on an outside click or Escape.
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
	const [aberto, setAberto] = useState(false),
		[modelo, setModelo] = useState<keyof typeof MODELOS>(
			modalidade === "venda" ? "venda" : "fiador",
		),
		[erro, setErro] = useState(""),
		[baixando, setBaixando] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!aberto) return;
		const fechar = (evento: PointerEvent) => {
			if (evento.target instanceof Node && !ref.current?.contains(evento.target)) setAberto(false);
		};
		const tecla = (evento: KeyboardEvent) => {
			if (evento.key === "Escape") setAberto(false);
		};
		document.addEventListener("pointerdown", fechar);
		document.addEventListener("keydown", tecla);
		return () => {
			document.removeEventListener("pointerdown", fechar);
			document.removeEventListener("keydown", tecla);
		};
	}, [aberto]);
	async function baixar() {
		setErro("");
		setBaixando(true);
		try {
			const parametros = new URLSearchParams(
				modelo === "administracao" ? { modalidade: "locacao", tipo: "administracao" }
				: modelo === "venda" ? { modalidade: "venda" }
				: { modalidade: "locacao", garantia: modelo },
			);
			const resposta = await fetch(`/api/contratos/modelo-base?${parametros.toString()}`);
			if (!resposta.ok) {
				const corpo: unknown = await resposta.json();
				throw new Error(
					(
						typeof corpo === "object" &&
							corpo !== null &&
							"mensagem" in corpo &&
							typeof corpo.mensagem === "string"
					) ?
						corpo.mensagem
					:	"Não foi possível baixar o modelo.",
				);
			}
			const url = URL.createObjectURL(await resposta.blob());
			const link = document.createElement("a");
			link.href = url;
			link.download = ARQUIVOS[modelo];
			document.body.appendChild(link);
			link.click();
			link.remove();
			setTimeout(() => {
				URL.revokeObjectURL(url);
			}, 60000);
			setAberto(false);
		} catch (falha) {
			setErro(falha instanceof Error ? falha.message : "Não foi possível baixar o modelo.");
		} finally {
			setBaixando(false);
		}
	}
	return (
		<div className="crm-base-download" ref={ref}>
			<button
				type="button"
				className="crm-secondary"
				aria-expanded={aberto}
				onClick={() => {
					setAberto(!aberto);
				}}
			>
				Download contrato base ▾
			</button>
			{aberto && (
				<div className="crm-base-download-panel">
					<label className="crm-field">
						Modelo
						<select
							value={modelo}
							disabled={baixando}
							onChange={(evento) => {
								const modelo = (Object.keys(MODELOS) as (keyof typeof MODELOS)[]).find(
									(chave) => chave === evento.target.value,
								);
								if (modelo) setModelo(modelo);
							}}
						>
							{(Object.entries(MODELOS) as [keyof typeof MODELOS, string][])
								.filter(([chave]) =>
									chave === "venda" ? modalidade !== "locacao" : modalidade !== "venda",
								)
								.map(([chave, rotulo]) => (
									<option key={chave} value={chave}>
										{rotulo}
									</option>
								))}
						</select>
					</label>
					<p className="crm-muted">
						Word editável com campos em vermelho, sem dados de contatos ou imóveis.
					</p>
					{erro && (
						<p role="alert" className="crm-error-banner">
							{erro}
						</p>
					)}
					<button
						className="crm-primary"
						type="button"
						disabled={baixando}
						onClick={() => void baixar()}
					>
						{baixando ? "Preparando…" : "Baixar Word"}
					</button>
				</div>
			)}
		</div>
	);
}
