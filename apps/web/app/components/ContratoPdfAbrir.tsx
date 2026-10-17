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
		const controlador = new AbortController();
		const estado = { vivo: true };
		const timer = setTimeout(() => {
			controlador.abort();
		}, 150000);
		void (async () => {
			try {
				const resposta = await fetch(src, { signal: controlador.signal });
				if (!resposta.ok) {
					const corpo: unknown = await resposta.json();
					const mensagem =
						(
							typeof corpo === "object" &&
							corpo !== null &&
							"mensagem" in corpo &&
							typeof corpo.mensagem === "string"
						) ?
							corpo.mensagem
						:	"";
					throw new Error(mensagem || "Não foi possível gerar o PDF.");
				}
				if (!resposta.headers.get("content-type")?.includes("application/pdf"))
					throw new Error("A resposta recebida não é um PDF.");
				const url = URL.createObjectURL(await resposta.blob());
				if (!estado.vivo) {
					URL.revokeObjectURL(url);
					return;
				}
				window.location.replace(url);
			} catch (falha) {
				if (estado.vivo)
					setErro(
						falha instanceof DOMException && falha.name === "AbortError" ?
							"A geração demorou mais que o esperado. O contrato está salvo; tente abrir o PDF novamente."
						: falha instanceof Error ? falha.message
						: "Não foi possível gerar o PDF.",
					);
			} finally {
				clearTimeout(timer);
			}
		})();
		return () => {
			estado.vivo = false;
			clearTimeout(timer);
			controlador.abort();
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
							setTentativa((atual) => atual + 1);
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
