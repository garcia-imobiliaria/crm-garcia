"use client";

import { useRelatarErro } from "../components/useRelatarErro";

/**
 * Error state of a panel page. It replaces only the content area, so the side menu stays usable.
 *
 * @param props - Component props.
 * @param props.error - Error thrown; reported, not shown: the message stays generic.
 * @param props.reset - Renders the segment again.
 *
 * @returns The rendered element.
 */
export default function ErroPainel({ error, reset }: { error: Error; reset: () => void }) {
	useRelatarErro(error);
	return (
		<main>
			<h1 className="text-xl font-bold mb-3">Não foi possível carregar esta página</h1>
			<p role="alert" className="mb-4">
				Verifique se a API e o banco estão disponíveis e tente novamente.
			</p>
			<button onClick={reset} className="crm-primary">
				Tentar novamente
			</button>
		</main>
	);
}
