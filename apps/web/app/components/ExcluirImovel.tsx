"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { enviarApi } from "@/lib/api-client";
import { acknowledgement, noContent, type Perfil } from "@crm/shared";
import { mensagemDeErro } from "./tipos";

/**
 * Delete action of a property file: managers delete after confirming, brokers request deletion with a reason.
 *
 * @param props - Component props.
 * @param props.id - Property ID.
 * @param props.perfil - Role of the logged-in user.
 *
 * @returns The rendered element.
 */
export default function ExcluirImovel({ id, perfil }: { id: string; perfil: Perfil }) {
	const router = useRouter();
	const [motivo, setMotivo] = useState("");
	const [mensagem, setMensagem] = useState("");
	const [enviando, setEnviando] = useState(false);
	const [solicitado, setSolicitado] = useState(false);
	const solicitar = perfil === "corretor";
	async function executar() {
		if (
			!solicitar &&
			!window.confirm(
				"Excluir definitivamente este imóvel e seus vínculos e fotos? Esta ação não pode ser desfeita.",
			)
		)
			return;
		setEnviando(true);
		setMensagem("");
		try {
			if (solicitar) {
				await enviarApi(`/imoveis/${id}/solicitacoes-exclusao`, acknowledgement, {
					body: { motivo },
				});
				setMensagem("Exclusão pendente de aprovação do administrador ou gerente.");
				setSolicitado(true);
			} else {
				await enviarApi(`/imoveis/${id}`, noContent, { method: "DELETE" });
				router.replace("/");
				router.refresh();
			}
		} catch (erro) {
			setMensagem(mensagemDeErro(erro));
		} finally {
			setEnviando(false);
		}
	}
	return (
		<div className="border-t mt-5 pt-4">
			{solicitar && (
				<label className="block text-sm text-gray-700">
					Motivo da solicitação (opcional)
					<textarea
						value={motivo}
						maxLength={2000}
						onChange={(e) => setMotivo(e.target.value)}
						className="w-full border rounded p-2 mt-1"
					/>
				</label>
			)}
			<button
				type="button"
				disabled={enviando || solicitado}
				onClick={executar}
				className="text-red-700 border border-red-300 rounded px-3 py-2 text-sm disabled:opacity-50"
			>
				{enviando ? "Enviando…" : solicitar ? "Solicitar exclusão" : "Excluir imóvel"}
			</button>
			{mensagem && (
				<p role="status" className="text-sm mt-3">
					{mensagem}
				</p>
			)}
		</div>
	);
}
