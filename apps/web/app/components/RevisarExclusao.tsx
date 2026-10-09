"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { enviarApi } from "@/lib/api-client";
import { mensagemDeErro } from "./tipos";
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
			await enviarApi(`/solicitacoes-exclusao/${id}/revisao`, { body: { decisao } });
			router.refresh();
		} catch (e) {
			setErro(mensagemDeErro(e));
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
					className="bg-red-700 text-white rounded px-3 py-2 text-sm disabled:opacity-50"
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
				<p role="alert" className="text-red-700 mt-2">
					{erro}
				</p>
			)}
		</div>
	);
}
