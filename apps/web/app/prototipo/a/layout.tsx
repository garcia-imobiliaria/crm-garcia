import Image from "next/image";
import Link from "next/link";

import { whatsapp } from "../dados";

import estilo from "./a.module.css";
import { fonte } from "./fonte";

/** Versão A: a placa de "vende" e "aluga" que a Garcia pinta nos muros vira a interface. */
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<div className={`${fonte.variable} ${estilo.site}`}>
			<header className={estilo.topo}>
				<Link href="/prototipo/a" aria-label="Garcia Imóveis, início">
					<Image src="/garcia-logo-simples.png" alt="Garcia" width={640} height={360} preload />
				</Link>
				<nav aria-label="Principal">
					<Link href="/prototipo/a?negocio=comprar">Comprar</Link>
					<Link href="/prototipo/a?negocio=alugar">Alugar</Link>
					<a href={whatsapp("Olá! Quero anunciar meu imóvel com a Garcia.")}>Anunciar meu imóvel</a>
				</nav>
				<a className={estilo.zap} href={whatsapp("Olá! Vim pelo site da Garcia.")}>
					Chamar no WhatsApp
				</a>
			</header>
			{children}
			<footer className={estilo.rodape}>
				<p className={estilo.muro}>
					3226-4440 <span>99896-5113</span>
				</p>
				<div>
					<p>
						Garcia Negócios Imobiliários, CRECI 007-J. Vendemos, alugamos e administramos imóveis em
						João Pessoa desde 1977.
					</p>
					<p>
						Avenida Senador Ruy Carneiro, sala 101, Manaíra
						<br />
						<a href="mailto:garcia@garciaimoveis.com.br">garcia@garciaimoveis.com.br</a>
					</p>
				</div>
			</footer>
		</div>
	);
}
