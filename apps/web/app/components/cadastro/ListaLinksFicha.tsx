"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { acknowledgement } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { mensagemDeErro } from "../tipos";

import CopiarLink from "./CopiarLink";

import type { RegistrationLinkRecord } from "@crm/shared";

const GARANTIA: Record<string, string> = {
	fiador: "fiador",
	fianca_aluguel: "fiança de aluguel",
	caucao: "caução",
};

const SITUACAO: Record<string, string> = {
	rascunho: "Em preenchimento",
	pendente: "Enviada, aguardando revisão",
	aprovado: "Aprovada",
	rejeitado: "Rejeitada",
};

/**
 * Links de ficha the user can see, with their state and, for the ones still open, buttons
 * to copy the address and to revoke.
 *
 * @param props - Component props.
 * @param props.links - Links from the API.
 * @param props.aoMudar - Reloads the links after one is revoked; defaults to refreshing the page.
 *
 * @returns The rendered list.
 */
export default function ListaLinksFicha({
	links,
	aoMudar,
}: {
	links: RegistrationLinkRecord[];
	aoMudar?: () => void;
}) {
	const [agora] = useState(() => Date.now());
	const router = useRouter();
	const [erro, setErro] = useState("");
	async function revogar(id: string) {
		if (!window.confirm("Revogar este link? Quem o recebeu não poderá mais usá-lo.")) return;
		setErro("");
		try {
			await enviarApi(`/cadastro/links/${id}`, acknowledgement, { method: "DELETE" });
			if (aoMudar) aoMudar();
			else router.refresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		}
	}
	if (!links.length) return <p>Nenhum link criado ainda.</p>;
	return (
		<>
			<ul className="crm-ficha-lista">
				{links.map((link) => {
					const aberto =
						!link.revogado_em &&
						Date.parse(link.expira_em) > agora &&
						(link.envio_status === null || link.envio_status === "rascunho");
					return (
						<li key={link.id}>
							<span>
								<strong>{link.papel === "fiador" ? "Fiador" : "Locatário"}</strong>
								{link.papel === "locatario" && link.modalidade && ` (${GARANTIA[link.modalidade]})`}
								{link.contato_nome && ` · ${link.contato_nome}`}
								{link.locatario_nome && ` de ${link.locatario_nome}`}
								{" · "}
								{link.revogado_em ?
									"Revogado"
								: Date.parse(link.expira_em) <= agora && link.envio_status !== "pendente" ?
									"Expirado"
								:	SITUACAO[link.envio_status ?? "rascunho"]}
								{aberto &&
									` · expira em ${new Date(link.expira_em).toLocaleDateString("pt-BR", {
										timeZone: "America/Sao_Paulo",
									})}`}
							</span>
							{link.url && <CopiarLink url={link.url} />}
							{aberto && (
								<button type="button" className="crm-secondary" onClick={() => revogar(link.id)}>
									Revogar
								</button>
							)}
						</li>
					);
				})}
			</ul>
			{erro && <p role="alert">{erro}</p>}
		</>
	);
}
