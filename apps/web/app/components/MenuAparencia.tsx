"use client";

import { Monitor, Moon, Sun, SunMoon } from "lucide-react";
import { useState } from "react";

import { cookieDaDensidade, densidadeDoCookie, DENSIDADES } from "@/lib/densidade";
import { cookieDoTema, temaDoCookie, TEMAS } from "@/lib/tema";

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { useSidebar } from "./ui/sidebar";

import type { LucideIcon } from "lucide-react";

import type { Densidade } from "@/lib/densidade";
import type { Tema } from "@/lib/tema";

/** How the panel looks in this browser. */
export interface Aparencia {
	tema: Tema;
	densidade: Densidade;
}

const ICONES_DO_TEMA: Record<Tema, LucideIcon> = { sistema: Monitor, claro: Sun, escuro: Moon };

/**
 * Sets a `data-*` attribute on every element that already carries it, so a choice applies at once.
 *
 * @param atributo - Attribute name.
 * @param valor - New value.
 */
function aplicar(atributo: "data-tema" | "data-densidade", valor: string) {
	for (const elemento of document.querySelectorAll(`[${atributo}]`))
		elemento.setAttribute(atributo, valor);
}

/**
 * The appearance in use and how to change it. Each choice goes to a cookie, for the server's next
 * render, and to the page. Call it where it stays mounted: the phone drawer unmounts its content.
 *
 * @param inicial - Appearance the server rendered with.
 *
 * @returns The current appearance and one setter per setting.
 */
export function useAparencia(inicial: Aparencia) {
	const [aparencia, setAparencia] = useState(inicial);
	return {
		...aparencia,
		escolherTema: (valor: string) => {
			const tema = temaDoCookie(valor);
			document.cookie = cookieDoTema(tema);
			aplicar("data-tema", tema);
			setAparencia((atual) => ({ ...atual, tema }));
		},
		escolherDensidade: (valor: string) => {
			const densidade = densidadeDoCookie(valor);
			document.cookie = cookieDaDensidade(densidade);
			aplicar("data-densidade", densidade);
			setAparencia((atual) => ({ ...atual, densidade }));
		},
	};
}

/**
 * Button of the side menu that opens the Aparência menu: tema and densidade.
 *
 * @param props - Component props.
 * @param props.aparencia - What `useAparencia` returned.
 *
 * @returns The rendered element.
 */
export default function MenuAparencia({
	aparencia,
}: {
	aparencia: ReturnType<typeof useAparencia>;
}) {
	const { isMobile, state } = useSidebar();
	const recolhido = !isMobile && state === "collapsed";
	return (
		// Não modal: o menu modal esconde o resto da página com `aria-hidden`, que ainda teria foco.
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger className="crm-menu-aparencia" aria-label="Aparência" title="Aparência">
				<SunMoon aria-hidden="true" />
			</DropdownMenuTrigger>
			<DropdownMenuContent side={recolhido ? "right" : "top"} align="end">
				<DropdownMenuLabel>Tema</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					aria-label="Tema"
					value={aparencia.tema}
					onValueChange={aparencia.escolherTema}
				>
					{TEMAS.map(([valor, rotulo]) => {
						const Icone = ICONES_DO_TEMA[valor];
						return (
							<DropdownMenuRadioItem key={valor} value={valor}>
								<Icone aria-hidden="true" />
								{rotulo}
							</DropdownMenuRadioItem>
						);
					})}
				</DropdownMenuRadioGroup>
				<DropdownMenuSeparator />
				<DropdownMenuLabel>Densidade</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					aria-label="Densidade"
					value={aparencia.densidade}
					onValueChange={aparencia.escolherDensidade}
				>
					{DENSIDADES.map(([valor, rotulo]) => (
						<DropdownMenuRadioItem key={valor} value={valor}>
							{rotulo}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
