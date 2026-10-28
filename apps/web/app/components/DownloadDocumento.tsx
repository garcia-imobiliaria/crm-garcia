"use client";

import { useState } from "react";

/**
 * Downloads only a successful document response; API errors remain visible in the panel.
 *
 * @param props - Component props.
 * @param props.href - Download address.
 * @param props.nome - File name to save.
 * @param props.formato - File format.
 * @param props.rotulo - Accessible name of the button.
 * @param props.children - Button content.
 *
 * @returns The rendered element.
 */
export default function DownloadDocumento({
	href,
	nome,
	formato,
	rotulo,
	children,
}: {
	href: string;
	nome: string;
	formato: "pdf" | "docx" | "xlsx";
	rotulo?: string;
	children: React.ReactNode;
}) {
	const [baixando, setBaixando] = useState(false),
		[erro, setErro] = useState("");
	async function baixar() {
		setErro("");
		setBaixando(true);
		try {
			const resposta = await fetch(href, { signal: AbortSignal.timeout(150000) });
			const mime = resposta.headers.get("content-type")?.split(";")[0];
			const esperado =
				formato === "pdf" ? "application/pdf"
				: formato === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
				: "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
			if (!resposta.ok || mime !== esperado) {
				let dados: unknown = null;
				try {
					dados = await resposta.json();
				} catch {
					// Resposta sem JSON: vale a mensagem padrão abaixo.
				}
				throw new Error(
					(
						typeof dados === "object" &&
							dados !== null &&
							"mensagem" in dados &&
							typeof dados.mensagem === "string"
					) ?
						dados.mensagem
					:	"Não foi possível baixar o documento. Tente novamente.",
				);
			}
			const blob = await resposta.blob();
			const url = URL.createObjectURL(blob),
				link = document.createElement("a");
			link.href = url;
			link.download = `${nome.replaceAll(/[\\/:*?"<>|]/g, "-")}.${formato}`;
			document.body.appendChild(link);
			link.click();
			link.remove();
			setTimeout(() => URL.revokeObjectURL(url), 60000);
		} catch (falha) {
			setErro(
				falha instanceof Error && falha.name !== "TimeoutError" ?
					falha.message
				:	"O documento demorou mais que o esperado. Tente novamente.",
			);
		} finally {
			setBaixando(false);
		}
	}
	return (
		<span className="crm-document-download">
			<button
				type="button"
				className="crm-link"
				aria-label={rotulo}
				disabled={baixando}
				aria-busy={baixando}
				onClick={() => void baixar()}
			>
				{baixando ? "Preparando…" : children}
			</button>
			{erro && (
				<span role="alert" className="crm-document-download-error">
					{erro}
				</span>
			)}
		</span>
	);
}
