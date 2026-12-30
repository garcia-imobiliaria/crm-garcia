import Image from "next/image";
import Link from "next/link";

import { whatsapp } from "../dados";

import estilo from "./b.module.css";
import { agua, terra } from "./fonte";

/** Versão B: o litoral, de Areia Dourada ao Altiplano, é o menu. */
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<div className={`${terra.variable} ${agua.variable} ${estilo.site}`}>
			<header className={estilo.topo}>
				<Link href="/prototipo/b" aria-label="Garcia Imóveis, início">
					<Image src="/garcia-logo-simples.png" alt="Garcia" width={640} height={360} preload />
				</Link>
				<nav aria-label="Principal">
					<a href={whatsapp("Olá! Quero anunciar meu imóvel com a Garcia.")}>Anunciar meu imóvel</a>
					<a className={estilo.zap} href={whatsapp("Olá! Vim pelo site da Garcia.")}>
						Falar no WhatsApp
					</a>
				</nav>
			</header>
			{children}
			<footer className={estilo.rodape}>
				<p>
					A Garcia fica em Manaíra, na Avenida Senador Ruy Carneiro, sala 101. Trabalhamos com
					imóveis em João Pessoa e Cabedelo desde 1977.
				</p>
				<p>
					(83) 3226-4440
					<br />
					(83) 99896-5113 no WhatsApp
					<br />
					garcia@garciaimoveis.com.br
				</p>
				<p>Garcia Negócios Imobiliários LTDA, CRECI 007-J</p>
			</footer>
		</div>
	);
}
