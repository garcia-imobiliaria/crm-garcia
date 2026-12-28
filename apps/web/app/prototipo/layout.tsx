import Link from "next/link";

import estilo from "./prototipo.module.css";

export const metadata = {
	title: "Versões do site | Garcia Imóveis",
	robots: { index: false, follow: false },
};

/** Faixa que troca de versão; fica fora do desenho de cada uma. */
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<>
			<nav className={estilo.faixa} aria-label="Versões">
				<span>Versão de teste</span>
				<Link href="/prototipo/a">A. Placa</Link>
				<Link href="/prototipo/b">B. Orla</Link>
				<Link href="/prototipo/c">C. Chaves</Link>
			</nav>
			{children}
		</>
	);
}
