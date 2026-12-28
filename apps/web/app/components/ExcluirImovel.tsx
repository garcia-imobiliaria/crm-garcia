"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { acknowledgement, noContent } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { mensagemDeErro } from "./tipos";

import type { Perfil } from "@crm/shared";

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
		<div>
			<h2>Exclusão do imóvel</h2>
			<p className="crm-muted mb-4">
				{solicitar ?
					"O imóvel só é excluído se um administrador ou gerente aprovar a solicitação, e então o cadastro, com fotos, documentos, vínculos e histórico, é apagado de vez."
				:	"Excluir apaga de vez o cadastro, com fotos, documentos, vínculos e histórico; os registros no Arquivo ficam, e um imóvel com contrato não pode ser excluído."
				}
			</p>
			{solicitar && (
				<label className="block text-sm text-(--texto-364153)">
					Motivo da solicitação (opcional)
					<textarea
						value={motivo}
						maxLength={2000}
						onChange={(evento) => setMotivo(evento.target.value)}
						className="w-full border rounded p-2 mt-1"
					/>
				</label>
			)}
			<button
				type="button"
				disabled={enviando || solicitado}
				onClick={executar}
				className="text-(--texto-bd0913) border border-(--borda-ffa4a4) rounded px-3 py-2 text-sm disabled:opacity-50"
			>
				{enviando ?
					"Enviando…"
				: solicitar ?
					"Solicitar exclusão"
				:	"Excluir imóvel"}
			</button>
			{mensagem && (
				<p role="status" className="text-sm mt-3">
					{mensagem}
				</p>
			)}
		</div>
	);
}
