"use client";
export default function Erro({ reset }: { error: Error; reset: () => void }) {
	return (
		<main id="conteudo" className="g-empty">
			<h1>Não foi possível carregar esta página</h1>
			<p>Tente novamente em alguns instantes.</p>
			<button className="g-button" onClick={reset}>
				Tentar novamente
			</button>
		</main>
	);
}
