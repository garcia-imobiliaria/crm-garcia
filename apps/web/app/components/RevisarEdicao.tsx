"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { acknowledgement } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { mensagemDeErro } from "./tipos";

/**
 * Approve and deny buttons of an edit request.
 *
 * @param props - Component props.
 * @param props.id - Edit request ID.
 *
 * @returns The rendered element.
 */
export default function RevisarEdicao({ id }: { id: string }) {
	const router = useRouter();
	const [enviando, setEnviando] = useState(false),
		[erro, setErro] = useState("");
	const [atualizando, startTransition] = useTransition();
	async function revisar(decisao: "aprovar" | "negar") {
		setEnviando(true);
		setErro("");
		try {
			await enviarApi(`/solicitacoes-edicao/${id}/revisao`, acknowledgement, { body: { decisao } });
			startTransition(() => router.refresh());
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setEnviando(false);
		}
	}
	return (
		<div className="crm-review-actions">
			{erro && (
				<p role="alert" className="text-(--texto-bd0913) w-full">
					{erro}
				</p>
			)}
			<button
				disabled={enviando || atualizando}
				onClick={() => revisar("aprovar")}
				className="crm-primary"
			>
				Aprovar alterações
			</button>
			<button
				disabled={enviando || atualizando}
				onClick={() => revisar("negar")}
				className="crm-secondary"
			>
				Recusar pedido
			</button>
		</div>
	);
}
