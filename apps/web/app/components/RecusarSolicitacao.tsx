"use client";

import { useEffect, useId, useRef, useState } from "react";

import { REFUSAL_REASON_MAX } from "@crm/shared";

/**
 * Modal that asks why a request is refused. It opens on mount with the cursor in the reason and
 * closes with Esc.
 *
 * @param props - Component props.
 * @param props.titulo - Title of the property.
 * @param props.sugestao - Reason already filled in, which the reviewer may change.
 * @param props.enviando - Whether the refusal is being sent.
 * @param props.erro - Message of a refusal that failed.
 * @param props.onRecusar - Sends the refusal.
 * @param props.onCancelar - Keeps the request waiting.
 *
 * @returns The rendered element.
 */
export default function RecusarSolicitacao({
	titulo,
	sugestao,
	enviando,
	erro,
	onRecusar,
	onCancelar,
}: {
	titulo: string;
	sugestao: string;
	enviando: boolean;
	erro: string;
	onRecusar: (motivo: string) => void;
	onCancelar: () => void;
}) {
	const dialog = useRef<HTMLDialogElement>(null),
		campo = useRef<HTMLTextAreaElement>(null),
		id = useId();
	const [motivo, setMotivo] = useState(sugestao);
	const [vazio, setVazio] = useState(false);
	useEffect(() => {
		const dialogo = dialog.current;
		if (dialogo && !dialogo.open) dialogo.showModal();
		campo.current?.focus();
		return () => {
			dialogo?.close();
		};
	}, []);
	const mensagem = vazio ? "Informe o motivo da recusa." : erro;
	return (
		<dialog
			ref={dialog}
			className="crm-media-confirm crm-refusal"
			aria-labelledby={`${id}-titulo`}
			onCancel={(evento) => {
				evento.preventDefault();
				if (!enviando) onCancelar();
			}}
		>
			<form
				noValidate
				onSubmit={(evento) => {
					evento.preventDefault();
					setVazio(!motivo.trim());
					if (motivo.trim()) onRecusar(motivo.trim());
					else campo.current?.focus();
				}}
			>
				<h2 id={`${id}-titulo`}>Recusar solicitação</h2>
				<p id={`${id}-ajuda`}>
					{titulo}. O corretor vai ler este motivo. Depois de enviado, ele não pode ser mudado.
				</p>
				<label className="crm-field">
					<span>Motivo da recusa</span>
					<textarea
						ref={campo}
						rows={4}
						required
						maxLength={REFUSAL_REASON_MAX}
						value={motivo}
						aria-invalid={vazio}
						aria-describedby={`${id}-ajuda`}
						onChange={(evento) => {
							setMotivo(evento.target.value);
							setVazio(false);
						}}
					/>
				</label>
				{mensagem && (
					<p role="alert" className="text-(--texto-bd0913)">
						{mensagem}
					</p>
				)}
				<div>
					<button type="button" className="crm-secondary" disabled={enviando} onClick={onCancelar}>
						Cancelar
					</button>
					<button className="crm-danger-button" disabled={enviando}>
						{enviando ? "Enviando…" : "Recusar solicitação"}
					</button>
				</div>
			</form>
		</dialog>
	);
}
