"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enviarApi } from "@/lib/api-client";
export default function RevisarEdicao({ id }) {
	const router = useRouter();
	const [enviando, setEnviando] = useState(false),
		[erro, setErro] = useState("");
	const [atualizando, startTransition] = useTransition();
	async function revisar(decisao) {
		setEnviando(true);
		setErro("");
		try {
			await enviarApi(`/solicitacoes-edicao/${id}/revisao`, { body: { decisao } });
			startTransition(() => router.refresh());
		} catch (e) {
			setErro(e.message);
		} finally {
			setEnviando(false);
		}
	}
	return (
		<div className="crm-review-actions">
			{erro && (
				<p role="alert" className="text-red-700 w-full">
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
