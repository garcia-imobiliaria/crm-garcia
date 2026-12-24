"use client";

import { useRelatarErro } from "../components/useRelatarErro";

/**
 * Error page of the showcase, with retry.
 *
 * @param props - Component props.
 * @param props.error - Error thrown; reported, not shown: the message stays generic.
 * @param props.retry - Asks the server for the page again (`reset` would only show the same error).
 *
 * @returns The error page.
 */
export default function Erro({ error, retry }: { error: Error; retry: () => void }) {
	useRelatarErro(error);
	return (
		<main id="conteudo" className="g-empty">
			<h1>Não foi possível carregar esta página</h1>
			<p>Tente novamente em alguns instantes.</p>
			<button className="g-button" onClick={retry}>
				Tentar novamente
			</button>
		</main>
	);
}
