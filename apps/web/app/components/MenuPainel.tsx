"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { VERSAO } from "@/lib/versao";

import Sair from "./Sair";
import SeletorTema from "./SeletorTema";
import { retornoCatalogo } from "./VoltarImoveis";

import type { MouseEvent } from "react";

import type { Perfil } from "@crm/shared";

import type { Tema } from "@/lib/tema";
import type { Usuario } from "@/lib/tipos";

type ItemMenu = [href: string, rotulo: string, desenho: string];

/**
 * Side menu of the panel with the sections the role may open and the pending request counts.
 *
 * @param props - Component props.
 * @param props.usuario - Logged-in user.
 * @param props.perfil - Role of the user.
 * @param props.pendentes - Pending edit requests.
 * @param props.exclusoes - Pending deletion requests.
 * @param props.tema - Colour theme chosen in this browser.
 *
 * @returns The rendered element.
 */
export default function MenuPainel({
	usuario,
	perfil,
	pendentes,
	exclusoes,
	tema,
}: {
	usuario: Usuario;
	perfil: Perfil;
	pendentes: number;
	exclusoes: number;
	tema: Tema;
}) {
	const pathname = usePathname();
	const router = useRouter();
	useEffect(() => {
		if (pathname !== "/" && !pathname.startsWith("/imovel/")) {
			try {
				sessionStorage.removeItem("crm-catalogo-retorno");
			} catch {
				// Storage is unavailable (private mode); there is nothing to clear.
			}
		}
	}, [pathname]);
	function navegar(evento: MouseEvent<HTMLAnchorElement>, href: string) {
		if (href !== "/") {
			try {
				sessionStorage.removeItem("crm-catalogo-retorno");
			} catch {
				// Storage is unavailable (private mode); there is nothing to clear.
			}
			return;
		}
		if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
		if (pathname.startsWith("/imovel/")) {
			evento.preventDefault();
			router.push(retornoCatalogo());
		}
	}
	const perfis: Record<Perfil, string> = {
		administrador: "Administrador",
		gerente: "Gerente",
		corretor: "Corretor",
		marketing: "Marketing",
		financeiro: "Financeiro",
	};
	const gestor = ["administrador", "gerente"].includes(perfil);
	const itens: ItemMenu[] = [
		["/", "Imóveis", "M3 10l9-7 9 7v10H3z M9 20v-7h6v7"],
		...(["administrador", "gerente", "corretor"].includes(perfil) ?
			([
				[
					"/contatos",
					"Contatos",
					"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
				],
				["/contratos", "Contratos", "M5 3h10l4 4v14H5z M9 11h6 M9 15h6"],
				["/mapeamento", "Mapeamento", "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"],
				["/arquivo", "Arquivo", "M3 6h18v15H3z M3 3h18v3 M9 11h6"],
				["/cadastro", "Cadastro", "M6 3h9l3 3v15H6z M9 11h6 M9 15h6"],
				[
					gestor ? "/administracao" : "/solicitacoes",
					gestor ? perfis[perfil] : "Minhas solicitações",
					"M4 5h16v14H4z M8 9h8 M8 13h5",
				],
			] satisfies ItemMenu[])
		:	[]),
		...(gestor ?
			([
				[
					"/integracoes/grupo-olx",
					"Grupo OLX",
					"M4 4h6v6H4z M14 14h6v6h-6z M14 4h6v6h-6z M4 14h6v6H4z",
				],
			] satisfies ItemMenu[])
		:	[]),
	];
	return (
		<aside className="crm-sidebar">
			<Link href="/" onClick={(evento) => navegar(evento, "/")} className="crm-brand">
				<span className="crm-brand-logo">
					<Image src="/garcia-logo-simples.png" width={96} height={54} alt="" />
				</span>
				<span>
					Garcia<small>GESTÃO IMOBILIÁRIA</small>
				</span>
			</Link>
			<Link
				href="/novidades"
				className="crm-versao"
				aria-current={pathname === "/novidades" ? "page" : undefined}
			>
				v{VERSAO}
			</Link>
			<div className="crm-sidebar-profile">
				<span className="crm-avatar">{usuario.nome.slice(0, 2).toUpperCase()}</span>
				<div>
					<strong>{usuario.nome}</strong>
					<small>{perfis[perfil]}</small>
				</div>
			</div>
			<p className="crm-menu-label">ESPAÇO DE TRABALHO</p>
			<nav aria-label="Navegação principal">
				{itens.map(([href, label, caminhoIcone]) => {
					const ativo =
						href === "/" ?
							pathname === "/" || pathname.startsWith("/imovel/")
						:	pathname.startsWith(href) ||
							(href === "/administracao" &&
								(pathname.startsWith("/solicitacoes-") || pathname.startsWith("/usuarios/")));
					const quantidade =
						["/administracao", "/solicitacoes"].includes(href) ? pendentes + exclusoes : 0;
					return (
						<Link
							key={href}
							href={href}
							onClick={(evento) => navegar(evento, href)}
							aria-current={ativo ? "page" : undefined}
							className={ativo ? "ativo" : ""}
						>
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.6"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
							>
								<path d={caminhoIcone} />
							</svg>
							{label}
							{quantidade > 0 && <span className="crm-count">{quantidade}</span>}
						</Link>
					);
				})}
			</nav>
			<div className="crm-sidebar-footer">
				<Link href="/site" target="_blank">
					Abrir site público ↗
				</Link>
				<SeletorTema inicial={tema} />
				<Sair />
			</div>
		</aside>
	);
}
