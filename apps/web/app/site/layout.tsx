import Image from "next/image";
import Link from "next/link";

import { metadadosSite, origemSite } from "@/lib/indexacao";
import { contato } from "@/lib/vitrine";

import "./vitrine.css";

import ContadorAcessos from "./ContadorAcessos";
import MenuEmpresa from "./MenuEmpresa";

export const metadata = {
	title: {
		default: "Garcia Imóveis | Encontre seu lugar na Paraíba",
		template: "%s | Garcia Imóveis",
	},
	description:
		"Desde 1977, conectando pessoas e imóveis na Paraíba. Conheça as opções da Garcia para comprar e alugar.",
	// Indexável e com URLs absolutas (canonical, Open Graph) só no build de produção.
	...metadadosSite(origemSite(process.env.NEXT_PUBLIC_SITE_URL)),
	openGraph: { siteName: "Garcia Imóveis", locale: "pt_BR", type: "website" },
};

/**
 * Showcase layout: header, menu and footer with the contact links.
 *
 * @param props - Component props.
 * @param props.children - Page content.
 *
 * @returns The layout.
 */
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<div className="garcia-site">
			<ContadorAcessos />
			<a className="g-skip" href="#conteudo">
				Pular para o conteúdo
			</a>
			<header className="g-header">
				<Link href="/site" aria-label="Garcia Imóveis — início">
					<Image
						src="/garcia-logo-simples.png"
						alt="Garcia Imóveis"
						width={640}
						height={360}
						preload
						className="g-logo"
					/>
				</Link>
				<nav aria-label="Navegação principal">
					<Link href="/site?finalidade=venda#imoveis">Comprar</Link>
					<Link href="/site?finalidade=aluguel#imoveis">Alugar</Link>
					<a
						href={contato("Olá! Quero anunciar meu imóvel com a Garcia.")}
						target="_blank"
						rel="noopener noreferrer"
					>
						Anunciar
					</a>
					<MenuEmpresa />
				</nav>
				<a className="g-button" href={contato()} target="_blank" rel="noopener noreferrer">
					Fale com a Garcia ↗
				</a>
			</header>
			{children}
			<footer className="g-footer" id="contato-garcia">
				<div>
					<Image
						src="/garcia-logo.png"
						alt="Garcia Imóveis"
						width={180}
						height={87}
						className="g-logo"
					/>
					<p>
						Uma história de confiança.
						<br />
						Um novo endereço para você.
					</p>
					<strong>Garcia Negócios Imobiliários LTDA</strong>
					<span>CRECI: 007-J</span>
				</div>
				<div>
					<strong>A Garcia</strong>
					<Link href="/site/quem-somos">Quem somos</Link>
					<Link href="/site/privacidade">Política de privacidade</Link>
					<Link href="/site?finalidade=venda#imoveis">Imóveis à venda</Link>
					<Link href="/site?finalidade=aluguel#imoveis">Imóveis para alugar</Link>
					<a
						href="https://www.instagram.com/garciaimobiliaria"
						target="_blank"
						rel="noopener noreferrer"
					>
						Instagram ↗
					</a>
				</div>
				<div>
					<strong>Vamos conversar</strong>
					<a href="tel:+558332264440">Telefone: (83) 3226-4440</a>
					<a href={contato()} target="_blank" rel="noopener noreferrer">
						WhatsApp: (83) 99896-5113
					</a>
					<a href="mailto:garcia@garciaimoveis.com.br">garcia@garciaimoveis.com.br</a>
					<address>
						Avenida Senador Ruy Carneiro, Sala 101
						<br />
						Manaíra · João Pessoa · PB
					</address>
				</div>
				<small>
					© {new Date().getFullYear()} Garcia Negócios Imobiliários LTDA · CRECI: 007-J. Valores e
					disponibilidade sujeitos a confirmação.
				</small>
			</footer>
		</div>
	);
}
