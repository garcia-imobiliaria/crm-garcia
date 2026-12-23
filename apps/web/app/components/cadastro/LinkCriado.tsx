"use client";

import CopiarLink from "./CopiarLink";

/**
 * The address of a new link de ficha, ready to copy. The links list offers it again while the link
 * is open.
 *
 * @param props - Component props.
 * @param props.url - Path of the link, from the creation answer.
 *
 * @returns The rendered notice.
 */
export default function LinkCriado({ url }: { url: string }) {
	const endereco = `${window.location.origin}${url}`;
	return (
		<div role="status" className="crm-ficha-grupo">
			<p>Link criado. Copie e envie ao cliente.</p>
			<input
				readOnly
				value={endereco}
				aria-label="Endereço do link"
				onFocus={(evento) => evento.target.select()}
			/>
			<CopiarLink url={url} />
		</div>
	);
}
