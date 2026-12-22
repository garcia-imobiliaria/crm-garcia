"use client";

import { useState } from "react";

/**
 * The address of a new link de ficha, shown once with a button to copy it: only a hash of the
 * token is stored, so the address cannot be shown again.
 *
 * @param props - Component props.
 * @param props.url - Path of the link, from the creation answer.
 *
 * @returns The rendered notice.
 */
export default function LinkCriado({ url }: { url: string }) {
	const [copiado, setCopiado] = useState(false);
	const endereco = `${window.location.origin}${url}`;
	return (
		<div role="status" className="crm-ficha-grupo">
			<p>Link criado. Copie agora: ele não será mostrado de novo.</p>
			<input
				readOnly
				value={endereco}
				aria-label="Endereço do link"
				onFocus={(evento) => evento.target.select()}
			/>
			<button
				type="button"
				className="crm-secondary"
				onClick={async () => {
					await navigator.clipboard.writeText(endereco);
					setCopiado(true);
				}}
			>
				{copiado ? "Copiado" : "Copiar link"}
			</button>
		</div>
	);
}
