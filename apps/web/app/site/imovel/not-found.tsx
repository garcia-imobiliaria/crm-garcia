import Link from "next/link";

/**
 * Not-found page of a property that left the showcase.
 *
 * @returns The page.
 */
export default function NaoEncontrado() {
	return (
		<main id="conteudo" className="g-empty">
			<h1>Este imóvel não está disponível na vitrine.</h1>
			<p>Conheça outras opções da Garcia.</p>
			<Link className="g-button" href="/site">
				Explorar imóveis
			</Link>
		</main>
	);
}
