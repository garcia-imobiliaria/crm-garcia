"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { PROPERTY_CHANGED_MESSAGE, reviewResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { useAvisoDecisao } from "./AvisoDecisao";
import RecusarSolicitacao from "./RecusarSolicitacao";
import { mensagemDeErro } from "./tipos";

import type { ReviewInput } from "@crm/shared";

/** Reason suggested when the approval failed because the property changed after the request. */
const IMOVEL_MUDOU = "O imóvel mudou depois da solicitação. Confira os dados e envie de novo.";

/**
 * Approve and refuse buttons of a request. Approving a deletion asks for confirmation; refusing
 * asks for the reason.
 *
 * @param props - Component props.
 * @param props.tipo - Kind of request.
 * @param props.id - Request ID.
 * @param props.titulo - Title of the property.
 *
 * @returns The rendered element.
 */
export default function RevisarSolicitacao({
	tipo,
	id,
	titulo,
}: {
	tipo: "edicao" | "exclusao";
	id: string;
	titulo: string;
}) {
	const router = useRouter();
	const avisar = useAvisoDecisao();
	const [enviando, setEnviando] = useState(false),
		[recusando, setRecusando] = useState(false),
		[sugestao, setSugestao] = useState(""),
		[erro, setErro] = useState("");
	const [atualizando, startTransition] = useTransition();
	const ocupado = enviando || atualizando;
	async function revisar(corpo: ReviewInput) {
		setEnviando(true);
		setErro("");
		try {
			await enviarApi(`/solicitacoes-${tipo}/${id}/revisao`, reviewResponse, { body: corpo });
			setRecusando(false);
			avisar(
				`Solicitação de “${titulo}” ${corpo.decisao === "aprovar" ? "aprovada" : "recusada"}.`,
			);
			// Atualiza a lista e o número do menu.
			startTransition(() => router.refresh());
		} catch (falha) {
			const mensagem = mensagemDeErro(falha);
			setErro(mensagem);
			if (mensagem === PROPERTY_CHANGED_MESSAGE) setSugestao(IMOVEL_MUDOU);
		} finally {
			setEnviando(false);
		}
	}
	function aprovar() {
		if (
			tipo === "exclusao" &&
			!window.confirm(
				"Aprovar e excluir definitivamente o imóvel? Esta ação não pode ser desfeita.",
			)
		)
			return;
		void revisar({ decisao: "aprovar" });
	}
	return (
		<div className="crm-review-actions">
			{erro && !recusando && (
				<p role="alert" className="text-(--texto-bd0913) w-full">
					{erro}
				</p>
			)}
			<button
				type="button"
				disabled={ocupado}
				onClick={aprovar}
				className={tipo === "exclusao" ? "crm-danger-button" : "crm-primary"}
			>
				{tipo === "exclusao" ? "Aprovar e excluir" : "Aprovar alterações"}
			</button>
			<button
				type="button"
				disabled={ocupado}
				onClick={() => {
					setErro("");
					setRecusando(true);
				}}
				className="crm-secondary"
			>
				Recusar
			</button>
			{recusando && (
				<RecusarSolicitacao
					titulo={titulo}
					sugestao={sugestao}
					enviando={enviando}
					erro={erro}
					onRecusar={(motivo) => void revisar({ decisao: "negar", motivo })}
					onCancelar={() => {
						setErro("");
						setRecusando(false);
					}}
				/>
			)}
		</div>
	);
}
