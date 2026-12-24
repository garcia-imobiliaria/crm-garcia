"use client";

import Link from "next/link";

import { useRelatarErro } from "./components/useRelatarErro";

/**
 * Error page of the panel, with retry and a link to the login.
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
		<main className="p-6 max-w-xl mx-auto">
			<h1 className="text-xl font-bold mb-3">Não foi possível carregar esta página</h1>
			<p role="alert" className="mb-4">
				Verifique se a API e o banco estão disponíveis e tente novamente.
			</p>
			<button
				onClick={retry}
				className="bg-(--fundo-1447e6) text-(--texto-ffffff) px-4 py-2 rounded mr-4"
			>
				Tentar novamente
			</button>
			<Link href="/login" className="underline">
				Ir para o login
			</Link>
		</main>
	);
}
