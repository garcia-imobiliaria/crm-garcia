import Link from "next/link";
export default function NaoEncontrado() {
	return (
		<main className="p-8">
			<h1 className="text-xl font-bold mb-4">Página ou imóvel não encontrado</h1>
			<Link href="/" className="text-blue-700 underline">
				Voltar para os imóveis
			</Link>
		</main>
	);
}
