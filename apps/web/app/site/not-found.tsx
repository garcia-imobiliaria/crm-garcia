import Link from "next/link";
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
