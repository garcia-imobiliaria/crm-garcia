import Link from "next/link";

import { contato } from "@/lib/vitrine";

export const metadata = { title: "Quem somos", alternates: { canonical: "/site/quem-somos" } };

/**
 * About-us page of the showcase.
 *
 * @returns The page.
 */
export default function QuemSomos() {
	return (
		<main id="conteudo" className="g-institutional">
			<span className="g-eyebrow">A GARCIA · DESDE 1977</span>
			<h1>
				Uma história feita de pessoas,
				<br />
				<em>confiança e novos endereços.</em>
			</h1>
			<div className="g-story">
				<div className="g-story-year">
					<strong>1977</strong>
					<span>O início da nossa história</span>
				</div>
				<div>
					<h2>Raízes na Paraíba. Olhar para o futuro.</h2>
					<p>
						A Imobiliária Garcia nasceu em 1977 e faz parte da trajetória do mercado imobiliário
						paraibano. Ao longo dos anos, acompanhamos famílias, proprietários e empresas em
						decisões de compra, locação e administração de imóveis em João Pessoa.
					</p>
					<p>
						Essa experiência continua presente no nosso atendimento: ouvir com atenção, conhecer o
						imóvel e explicar cada etapa com clareza. Hoje, unimos essa proximidade a novas
						ferramentas para facilitar sua busca e o contato com nossa equipe.
					</p>
				</div>
			</div>
			<section>
				<h2>O que importa para nós</h2>
				<div className="g-values">
					{[
						[
							"Proximidade",
							"Cada pessoa tem um momento e uma necessidade. A conversa é o nosso ponto de partida.",
						],
						[
							"Clareza",
							"Informações compreensíveis para você avaliar as opções e dar o próximo passo.",
						],
						[
							"Cuidado com o patrimônio",
							"Atenção aos detalhes na compra, na locação e no relacionamento com proprietários.",
						],
					].map(([titulo, paragrafo]) => (
						<article key={titulo}>
							<h3>{titulo}</h3>
							<p>{paragrafo}</p>
						</article>
					))}
				</div>
			</section>
			<section>
				<h2>Venha conversar com a Garcia</h2>
				<p>Avenida Senador Ruy Carneiro, Sala 101 — Manaíra — João Pessoa — PB.</p>
				<p>Garcia Negócios Imobiliários LTDA · CRECI: 007-J</p>
				<div className="g-actions">
					<a className="g-button" href={contato()} target="_blank" rel="noopener noreferrer">
						Falar com nossa equipe ↗
					</a>
					<Link className="g-text-link" href="/site#imoveis">
						Conhecer os imóveis →
					</Link>
				</div>
			</section>
		</main>
	);
}
