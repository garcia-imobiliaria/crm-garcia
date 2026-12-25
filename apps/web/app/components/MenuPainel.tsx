"use client";

import {
	Archive,
	ClipboardList,
	ExternalLink,
	FileText,
	House,
	Map as IconeMapa,
	Inbox,
	LayoutGrid,
	Menu,
	PanelLeftClose,
	PanelLeftOpen,
	ShieldCheck,
	Users,
	X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { NOMES_PERFIS } from "@/lib/perfis";
import { VERSAO } from "@/lib/versao";

import MenuAparencia, { useAparencia } from "./MenuAparencia";
import Sair from "./Sair";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	useSidebar,
} from "./ui/sidebar";
import { retornoCatalogo } from "./VoltarImoveis";

import type { LucideIcon } from "lucide-react";
import type { MouseEvent } from "react";

import type { Perfil } from "@crm/shared";

import type { Usuario } from "@/lib/tipos";

import type { Aparencia } from "./MenuAparencia";

type ItemMenu = [href: string, rotulo: string, Icone: LucideIcon];

/** Props shared by the menu and its parts. */
interface PropsMenu {
	usuario: Usuario;
	perfil: Perfil;
	pendentes: number;
	exclusoes: number;
	aparencia: Aparencia;
}

/**
 * Sections the role may open, in menu order.
 *
 * @param perfil - Role of the user.
 *
 * @returns The menu items.
 */
function itensDoPerfil(perfil: Perfil): ItemMenu[] {
	const gestor = ["administrador", "gerente"].includes(perfil);
	return [
		["/", "Imóveis", House],
		...(["administrador", "gerente", "corretor"].includes(perfil) ?
			([
				["/contatos", "Contatos", Users],
				["/contratos", "Contratos", FileText],
				["/mapeamento", "Mapeamento", IconeMapa],
				["/arquivo", "Arquivo", Archive],
				["/cadastro", "Cadastro", ClipboardList],
				gestor ?
					["/administracao", NOMES_PERFIS[perfil], ShieldCheck]
				:	["/solicitacoes", "Minhas solicitações", Inbox],
			] satisfies ItemMenu[])
		:	[]),
		...(gestor ? ([["/integracoes/grupo-olx", "Grupo OLX", LayoutGrid]] satisfies ItemMenu[]) : []),
	];
}

/**
 * Whether a menu item matches the current page.
 *
 * @param href - Item address.
 * @param pathname - Current path.
 *
 * @returns `true` for the item of the open section.
 */
function itemAtivo(href: string, pathname: string): boolean {
	if (href === "/") return pathname === "/" || pathname.startsWith("/imovel/");
	return (
		pathname.startsWith(href) ||
		(href === "/administracao" &&
			(pathname.startsWith("/solicitacoes-") || pathname.startsWith("/usuarios/")))
	);
}

/**
 * Forgets the catalogue's return point outside the catalogue (private mode has no storage).
 */
function esquecerRetornoCatalogo(): void {
	try {
		sessionStorage.removeItem("crm-catalogo-retorno");
	} catch {
		// Storage is unavailable (private mode); there is nothing to clear.
	}
}

/**
 * Logo, name and version of the panel. Folded, only the logo shows.
 *
 * @param props - Component props.
 * @param props.aoNavegar - Click handler of the logo link.
 *
 * @returns The rendered element.
 */
function Marca({ aoNavegar }: { aoNavegar: (evento: MouseEvent<HTMLAnchorElement>) => void }) {
	const pathname = usePathname();
	return (
		<div className="crm-menu-marca">
			<Link href="/" onClick={aoNavegar} className="crm-menu-marca-link">
				<span className="crm-menu-logo">
					<Image src="/garcia-logo-simples.png" width={96} height={54} alt="" />
				</span>
				<span className="crm-menu-nome">
					Garcia <small>GESTÃO IMOBILIÁRIA</small>
				</span>
			</Link>
			<LinkVersao atual={pathname === "/novidades"} />
		</div>
	);
}

/**
 * The CRM version, linking to Novidades.
 *
 * @param props - Component props.
 * @param props.atual - Whether Novidades is the current page.
 *
 * @returns The rendered element.
 */
function LinkVersao({ atual }: { atual: boolean }) {
	return (
		<Link href="/novidades" className="crm-versao" aria-current={atual ? "page" : undefined}>
			v{VERSAO}
		</Link>
	);
}

/**
 * Folds the menu to icons or opens it again; in the phone drawer, closes the drawer.
 *
 * @returns The rendered element.
 */
function BotaoRecolher() {
	const { open, toggleSidebar, isMobile, setOpenMobile } = useSidebar();
	if (isMobile)
		return (
			<button
				type="button"
				onClick={() => setOpenMobile(false)}
				aria-label="Fechar menu"
				className="crm-menu-recolher"
			>
				<X aria-hidden="true" />
			</button>
		);
	const Icone = open ? PanelLeftClose : PanelLeftOpen;
	return (
		<button
			type="button"
			onClick={toggleSidebar}
			aria-label={open ? "Recolher menu lateral" : "Expandir menu lateral"}
			aria-keyshortcuts="Control+B"
			className="crm-menu-recolher"
		>
			<Icone aria-hidden="true" />
		</button>
	);
}

/**
 * Phone top bar: the logo and the button that opens the menu drawer.
 *
 * @returns The rendered element.
 */
function BarraCelular() {
	const { setOpenMobile } = useSidebar();
	const pathname = usePathname();
	return (
		<div className="crm-menu-celular">
			<Link href="/" className="crm-menu-marca-link" aria-label="Garcia, início">
				<span className="crm-menu-logo">
					<Image src="/garcia-logo-simples.png" width={96} height={54} alt="" />
				</span>
			</Link>
			<LinkVersao atual={pathname === "/novidades"} />
			<button
				type="button"
				onClick={() => setOpenMobile(true)}
				aria-label="Abrir menu"
				className="crm-menu-abrir"
			>
				<Menu aria-hidden="true" />
			</button>
		</div>
	);
}

/**
 * Sections, profile and footer of the menu, inside the provider.
 *
 * @param props - Component props.
 * @param props.usuario - Logged-in user.
 * @param props.perfil - Role of the user.
 * @param props.pendentes - Pending edit requests.
 * @param props.exclusoes - Pending deletion requests.
 * @param props.aparencia - Tema and densidade chosen in this browser.
 *
 * @returns The rendered element.
 */
function ConteudoMenu({ usuario, perfil, pendentes, exclusoes, aparencia: inicial }: PropsMenu) {
	const aparencia = useAparencia(inicial);
	const pathname = usePathname();
	const router = useRouter();
	const { setOpenMobile } = useSidebar();
	useEffect(() => {
		if (pathname !== "/" && !pathname.startsWith("/imovel/")) esquecerRetornoCatalogo();
	}, [pathname]);
	function navegar(evento: MouseEvent<HTMLAnchorElement>, href: string) {
		setOpenMobile(false);
		if (href !== "/") {
			esquecerRetornoCatalogo();
			return;
		}
		if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
		if (pathname.startsWith("/imovel/")) {
			evento.preventDefault();
			router.push(retornoCatalogo());
		}
	}
	return (
		<>
			<BarraCelular />
			<Sidebar collapsible="icon">
				<SidebarHeader className="crm-menu-topo">
					<Marca aoNavegar={(evento) => navegar(evento, "/")} />
					<BotaoRecolher />
				</SidebarHeader>
				<SidebarContent>
					<div className="crm-menu-perfil">
						<span className="crm-avatar" aria-hidden="true">
							{usuario.nome.slice(0, 2).toUpperCase()}
						</span>
						<div>
							<strong>{usuario.nome}</strong>
							<small>{NOMES_PERFIS[perfil]}</small>
						</div>
					</div>
					<SidebarGroup>
						<SidebarGroupLabel className="crm-menu-secao">ESPAÇO DE TRABALHO</SidebarGroupLabel>
						<nav aria-label="Navegação principal">
							<SidebarMenu>
								{itensDoPerfil(perfil).map(([href, rotulo, Icone]) => {
									const ativo = itemAtivo(href, pathname);
									const quantidade =
										["/administracao", "/solicitacoes"].includes(href) ? pendentes + exclusoes : 0;
									return (
										<SidebarMenuItem key={href}>
											<SidebarMenuButton
												asChild
												isActive={ativo}
												tooltip={rotulo}
												size="lg"
												className="crm-menu-item"
											>
												<Link
													href={href}
													onClick={(evento) => navegar(evento, href)}
													aria-current={ativo ? "page" : undefined}
												>
													<Icone aria-hidden="true" />
													<span>{rotulo}</span>
													{quantidade > 0 && (
														<>
															<span className="crm-menu-contador">{quantidade}</span>
															<span className="crm-menu-ponto" aria-hidden="true" />
														</>
													)}
												</Link>
											</SidebarMenuButton>
										</SidebarMenuItem>
									);
								})}
							</SidebarMenu>
						</nav>
					</SidebarGroup>
				</SidebarContent>
				<SidebarFooter className="crm-menu-rodape">
					<div className="crm-menu-atalhos">
						<Link href="/site" prefetch={false} target="_blank" className="crm-menu-site">
							<ExternalLink aria-hidden="true" />
							<span>Abrir site público</span>
						</Link>
						<MenuAparencia aparencia={aparencia} />
					</div>
					<Sair />
				</SidebarFooter>
			</Sidebar>
		</>
	);
}

/**
 * Side menu of the panel: sections the role may open with the pending request counts. On a
 * computer it folds to icons (button or Ctrl+B, remembered per browser); on a phone it opens as a
 * drawer from the top bar.
 *
 * @param props - Component props.
 * @param props.usuario - Logged-in user.
 * @param props.perfil - Role of the user.
 * @param props.pendentes - Pending edit requests.
 * @param props.exclusoes - Pending deletion requests.
 * @param props.aparencia - Tema and densidade chosen in this browser.
 * @param props.aberto - Whether this browser left the menu open (cookie).
 *
 * @returns The rendered element.
 */
export default function MenuPainel({ aberto, ...props }: PropsMenu & { aberto: boolean }) {
	return (
		<SidebarProvider defaultOpen={aberto} className="contents">
			<ConteudoMenu {...props} />
		</SidebarProvider>
	);
}
