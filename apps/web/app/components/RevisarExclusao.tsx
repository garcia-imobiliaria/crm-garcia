"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { acknowledgement } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { mensagemDeErro } from "./tipos";

/**
 * Approve and deny buttons of a deletion request; approving asks for confirmation.
 *
 * @param props - Component props.
 * @param props.id - Deletion request ID.
 *
 * @returns The rendered element.
 */
export default function RevisarExclusao({ id }: { id: string }) {
	const router = useRouter();
	const [erro, setErro] = useState("");
	const [enviando, setEnviando] = useState(false);
	async function revisar(decisao: "aprovar" | "negar") {
		if (
			decisao === "aprovar" &&
			!window.confirm(
				"Aprovar e excluir definitivamente o imóvel? Esta ação não pode ser desfeita.",
			)
		)
			return;
		setEnviando(true);
		setErro("");
		try {
			await enviarApi(`/solicitacoes-exclusao/${id}/revisao`, acknowledgement, {
				body: { decisao },
			});
			router.refresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setEnviando(false);
		}
	}
	return (
		<div className="mt-3">
			<div className="flex flex-wrap gap-3">
				<button
					disabled={enviando}
					onClick={() => revisar("aprovar")}
					className="bg-(--fundo-bd0913) text-(--texto-ffffff) rounded px-3 py-2 text-sm disabled:opacity-50"
				>
					Aprovar e excluir
				</button>
				<button
					disabled={enviando}
					onClick={() => revisar("negar")}
					className="border rounded px-3 py-2 text-sm disabled:opacity-50"
				>
					Negar
				</button>
			</div>
			{erro && (
				<p role="alert" className="text-(--texto-bd0913) mt-2">
					{erro}
				</p>
			)}
		</div>
	);
}
