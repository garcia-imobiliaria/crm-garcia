"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * Fetches the PDF through the panel and replaces this page with it. The first conversion by
 * LibreOffice may take a while, so the wait is announced and a failure can be retried.
 *
 * @param props - Component props.
 * @param props.src - Panel path of the PDF.
 *
 * @returns The waiting or error message; the PDF takes over the tab when ready.
 */
export default function ContratoPdfAbrir({ src }: { src: string }) {
	const [erro, setErro] = useState(""),
		[tentativa, setTentativa] = useState(0);
	useEffect(() => {
		const ac = new AbortController();
		const estado = { vivo: true };
		const timer = setTimeout(() => {
			ac.abort();
		}, 150000);
		void (async () => {
			try {
				const r = await fetch(src, { signal: ac.signal });
				if (!r.ok) {
					const j: unknown = await r.json();
					const mensagem =
						(
							typeof j === "object" &&
							j !== null &&
							"mensagem" in j &&
							typeof j.mensagem === "string"
						) ?
							j.mensagem
						:	"";
					throw new Error(mensagem || "Não foi possível gerar o PDF.");
				}
				if (!r.headers.get("content-type")?.includes("application/pdf"))
					throw new Error("A resposta recebida não é um PDF.");
				const url = URL.createObjectURL(await r.blob());
				if (!estado.vivo) {
					URL.revokeObjectURL(url);
					return;
				}
				window.location.replace(url);
			} catch (e) {
				if (estado.vivo)
					setErro(
						e instanceof DOMException && e.name === "AbortError" ?
							"A geração demorou mais que o esperado. O contrato está salvo; tente abrir o PDF novamente."
						: e instanceof Error ? e.message
						: "Não foi possível gerar o PDF.",
					);
			} finally {
				clearTimeout(timer);
			}
		})();
		return () => {
			estado.vivo = false;
			clearTimeout(timer);
			ac.abort();
		};
	}, [src, tentativa]);
	return (
		<main className="crm-sheet">
			<h1>{erro ? "Não foi possível abrir o PDF" : "Preparando o PDF"}</h1>
			{erro ?
				<>
					<p role="alert">{erro}</p>
					<button
						className="crm-primary"
						onClick={() => {
							setErro("");
							setTentativa((v) => v + 1);
						}}
					>
						Tentar novamente
					</button>
				</>
			:	<p role="status">O PDF será aberto nesta aba assim que estiver pronto.</p>}
			<p>
				<Link href="/contratos">Voltar aos contratos</Link>
			</p>
		</main>
	);
}
