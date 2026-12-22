import Link from "next/link";

/**
 * Not-found page of the panel.
 *
 * @returns The page.
 */
export default function NaoEncontrado() {
	return (
		<main className="p-8">
			<h1 className="text-xl font-bold mb-4">Página ou imóvel não encontrado</h1>
			<Link href="/" className="text-(--texto-1447e6) underline">
				Voltar para os imóveis
			</Link>
		</main>
	);
}
