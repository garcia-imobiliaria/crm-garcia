"use client";

import { useState } from "react";

/** Formulário curto de contato; nesta prévia nada é enviado. */
export default function Formulario({ mensagem, classe }: { mensagem: string; classe: string }) {
	const [enviado, setEnviado] = useState(false);
	if (enviado)
		return (
			<p className={classe} role="status">
				Nesta versão de teste nada é enviado. No site, a equipe receberia seu pedido agora.
			</p>
		);
	return (
		<form
			className={classe}
			onSubmit={(evento) => {
				evento.preventDefault();
				setEnviado(true);
			}}
		>
			<label>
				Nome
				<input name="nome" autoComplete="name" required />
			</label>
			<label>
				Telefone com DDD
				<input name="telefone" type="tel" autoComplete="tel" required />
			</label>
			<label>
				Mensagem
				<textarea name="mensagem" rows={3} defaultValue={mensagem} />
			</label>
			<button>Pedir contato</button>
			<small>Usaremos seus dados para responder sobre este imóvel.</small>
		</form>
	);
}
