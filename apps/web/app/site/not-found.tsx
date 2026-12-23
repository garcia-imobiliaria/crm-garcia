import Link from "next/link";

export const metadata = { title: "Página não encontrada" };

/**
 * Not-found page of the public site, for any address that isn't a page.
 *
 * @returns The page.
 */
export default function NaoEncontrado() {
	return (
		<main id="conteudo" className="g-empty">
			<h1>Página não encontrada</h1>
			<p>O endereço pode ter mudado. Conheça os imóveis da Garcia.</p>
			<Link className="g-button" href="/site">
				Explorar imóveis
			</Link>
		</main>
	);
}
