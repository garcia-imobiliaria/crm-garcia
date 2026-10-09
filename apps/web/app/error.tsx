"use client";
import Link from "next/link";
export default function Erro({ reset }: { error: Error; reset: () => void }) {
	return (
		<main className="p-6 max-w-xl mx-auto">
			<h1 className="text-xl font-bold mb-3">Não foi possível carregar esta página</h1>
			<p role="alert" className="mb-4">
				Verifique se a API e o banco estão disponíveis e tente novamente.
			</p>
			<button onClick={reset} className="bg-blue-700 text-white px-4 py-2 rounded mr-4">
				Tentar novamente
			</button>
			<Link href="/login" className="underline">
				Ir para o login
			</Link>
		</main>
	);
}
