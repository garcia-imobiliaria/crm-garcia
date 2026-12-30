import Image from "next/image";
import Link from "next/link";

import { whatsapp } from "../dados";

import estilo from "./c.module.css";
import { corpo, letreiro } from "./fonte";

/** Versão C: o quadro de chaves da imobiliária. */
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<div className={`${corpo.variable} ${letreiro.variable} ${estilo.site}`}>
			<header className={estilo.topo}>
				<Link href="/prototipo/c" aria-label="Garcia Imóveis, início">
					<Image src="/garcia-logo-simples.png" alt="Garcia" width={640} height={360} preload />
				</Link>
				<nav aria-label="Principal">
					<Link href="/prototipo/c?negocio=comprar#livro">Comprar</Link>
					<Link href="/prototipo/c?negocio=alugar#livro">Alugar</Link>
					<Link href="/prototipo/c#proprietarios">Proprietários</Link>
				</nav>
				<a className={estilo.zap} href={whatsapp("Olá! Vim pelo site da Garcia.")}>
					(83) 99896-5113
				</a>
			</header>
			{children}
			<footer className={estilo.rodape}>
				<p>
					<b>Garcia Negócios Imobiliários</b>
					<br />
					CRECI 007-J
				</p>
				<p>
					Avenida Senador Ruy Carneiro, sala 101
					<br />
					Manaíra, João Pessoa
				</p>
				<p>
					(83) 3226-4440
					<br />
					garcia@garciaimoveis.com.br
				</p>
			</footer>
		</div>
	);
}
