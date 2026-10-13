"use client";
import type { Imovel } from "@/lib/tipos";
import { useState } from "react";

/**
 * Public link of a property: open or copy it when the property is published on the site.
 *
 * @param props - Component props.
 * @param props.imovel - Property being shown.
 *
 * @returns The rendered element.
 */
export default function LinkPublicoImovel({ imovel }: { imovel: Imovel }) {
	const [mensagem, setMensagem] = useState("");
	const publicado =
		imovel.publicado_site &&
		imovel.ativo !== false &&
		(imovel.status === "disponivel" || imovel.status === "reservado");
	const base = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
	const caminho = `${base}/site/imovel/${imovel.id}`;
	async function copiar() {
		try {
			await navigator.clipboard.writeText(new URL(caminho, window.location.origin).href);
			setMensagem("Link copiado!");
		} catch {
			setMensagem(
				"Não foi possível copiar automaticamente. Copie o endereço pelo link “Abrir no site”.",
			);
		}
	}
	return (
		<section className="crm-sheet crm-public-link">
			<h2>Imóvel no site</h2>
			{publicado ? (
				<>
					<p className="crm-muted">Compartilhe a página deste imóvel com seu cliente.</p>
					<div className="crm-public-link-actions">
						<a className="crm-primary" href={caminho} target="_blank" rel="noopener noreferrer">
							Abrir no site ↗
						</a>
						<button className="crm-secondary" onClick={copiar}>
							Copiar link
						</button>
					</div>
					<p role="status" aria-live="polite">
						{mensagem}
					</p>
					{!base && (
						<small className="crm-muted">
							Na versão local, o link só abre em um computador com acesso a este servidor.
						</small>
					)}
				</>
			) : (
				<p className="crm-muted">
					Este imóvel não está disponível no site. Para compartilhar, ele precisa estar ativo,
					disponível ou em negociação e com “Publicar no site” habilitado.
				</p>
			)}
		</section>
	);
}
