"use client";

import { useState } from "react";

/**
 * Title field of a gallery photo, saved when the person leaves it. What is being typed stays in
 * the field while the gallery refreshes, until the page brings that same title.
 *
 * @param props - Component props.
 * @param props.salvo - Title the page has.
 * @param props.ocupado - Whether the gallery is locked.
 * @param props.onSalvar - Saves the new title.
 *
 * @returns The rendered element.
 */
export default function TituloFoto({
	salvo,
	ocupado,
	onSalvar,
}: {
	salvo: string;
	ocupado: boolean;
	onSalvar: (texto: string) => void;
}) {
	/** Typed and not yet back from the server; null shows the saved title. */
	const [digitado, setDigitado] = useState<string | null>(null);

	/** Last title sent: the page may still show an older one when the next is typed. */
	const [enviado, setEnviado] = useState(salvo);
	if (digitado === salvo && enviado === salvo) setDigitado(null);

	function sair() {
		if (digitado === null) return;
		const texto = digitado.trim();
		setDigitado(texto);
		if (texto === salvo && texto === enviado) return;
		setEnviado(texto);
		onSalvar(texto);
	}

	return (
		<label className="crm-field">
			Título da foto
			<input
				value={digitado ?? salvo}
				maxLength={160}
				placeholder="Ex.: Sala de estar"
				disabled={ocupado}
				onChange={(evento) => setDigitado(evento.target.value)}
				onBlur={sair}
			/>
		</label>
	);
}
