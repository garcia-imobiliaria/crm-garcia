"use client";
import { useState } from "react";

/** Downloads only a successful document response; API errors remain visible in the panel. */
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
			const r = await fetch(href, { signal: AbortSignal.timeout(150000) });
			const mime = r.headers.get("content-type")?.split(";")[0];
			const esperado =
				formato === "pdf"
					? "application/pdf"
					: formato === "xlsx"
						? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
						: "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
			if (!r.ok || mime !== esperado) {
				const dados: unknown = await r.json().catch(() => null);
				throw new Error(
					typeof dados === "object" &&
						dados !== null &&
						"mensagem" in dados &&
						typeof dados.mensagem === "string"
						? dados.mensagem
						: "Não foi possível baixar o documento. Tente novamente.",
				);
			}
			const blob = await r.blob();
			const url = URL.createObjectURL(blob),
				a = document.createElement("a");
			a.href = url;
			a.download = `${nome.replace(/[\\/:*?"<>|]/g, "-")}.${formato}`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 60000);
		} catch (e) {
			setErro(
				e instanceof Error && e.name !== "TimeoutError"
					? e.message
					: "O documento demorou mais que o esperado. Tente novamente.",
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
