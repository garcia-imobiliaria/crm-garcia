"use client";

import { Link2, MessageCircle, Share2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { tituloImovel } from "@/lib/apresentacao-imovel";
import { linkDoWhatsApp, textoDoCompartilhamento } from "@/lib/compartilhamento";

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu";

import type { Imovel } from "@/lib/tipos";

/** Telas em que o dedo é o ponteiro principal: celulares e tablets. */
const TOQUE = "(pointer: coarse)";

/**
 * Avisa quando o ponteiro principal muda, como ao ligar um mouse num tablet.
 *
 * @param avisar - Chamado a cada mudança.
 *
 * @returns Função que deixa de observar.
 */
function observarPonteiro(avisar: () => void) {
	const consulta = window.matchMedia(TOQUE);
	consulta.addEventListener("change", avisar);
	return () => {
		consulta.removeEventListener("change", avisar);
	};
}

/**
 * Se o toque deve abrir o compartilhamento do próprio aparelho. No computador vale o menu, mesmo
 * que o navegador ofereça o `navigator.share`.
 *
 * @returns `true` num aparelho de toque com `navigator.share`.
 */
const usaFolhaDoAparelho = () =>
	typeof navigator.share === "function" && window.matchMedia(TOQUE).matches;

/**
 * Endereço completo da página pública do imóvel.
 *
 * @param id - Id do imóvel.
 *
 * @returns O link, no site configurado ou neste servidor.
 */
const linkPublico = (id: string) =>
	new URL(
		`${(process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "")}/site/imovel/${id}`,
		window.location.origin,
	).href;

/**
 * Item que abre o WhatsApp com o texto pronto. O texto leva o endereço completo, que só existe no
 * navegador: por isso é montado aqui, com o menu aberto.
 *
 * @param props - Component props.
 * @param props.texto - Monta a mensagem.
 *
 * @returns O item do menu.
 */
function ItemWhatsApp({ texto }: { texto: () => string }) {
	return (
		<DropdownMenuItem asChild>
			<a href={linkDoWhatsApp(texto())} target="_blank" rel="noopener noreferrer">
				<MessageCircle aria-hidden="true" />
				WhatsApp
			</a>
		</DropdownMenuItem>
	);
}

/**
 * Botão "Compartilhar" de um imóvel que está no site: no celular abre o compartilhamento do
 * aparelho; no computador, um menu com o WhatsApp e a cópia do link.
 *
 * @param props - Component props.
 * @param props.imovel - Property being shared.
 * @param props.className - Classes of the button.
 *
 * @returns The button and the line that announces the result.
 */
export default function CompartilharImovel({
	imovel,
	className,
}: {
	imovel: Imovel & { id: string };
	className: string;
}) {
	const [mensagem, setMensagem] = useState("");
	const noAparelho = useSyncExternalStore(observarPonteiro, usaFolhaDoAparelho, () => false);
	const texto = () =>
		textoDoCompartilhamento(
			{ titulo: tituloImovel(imovel), bairro: imovel.bairro, cidade: imovel.cidade },
			linkPublico(imovel.id),
		);
	async function compartilhar() {
		setMensagem("");
		try {
			// Só `text`: com `url` junto, o aplicativo repetiria o link que já está no texto.
			await navigator.share({ text: texto() });
		} catch (falha) {
			// Fechar a folha sem escolher ninguém não é um erro.
			if (falha instanceof DOMException && falha.name === "AbortError") return;
			setMensagem("Não foi possível compartilhar. Copie o endereço pelo link “Abrir no site”.");
		}
	}
	async function copiar() {
		try {
			await navigator.clipboard.writeText(linkPublico(imovel.id));
			setMensagem("Link copiado!");
		} catch {
			setMensagem(
				"Não foi possível copiar automaticamente. Copie o endereço pelo link “Abrir no site”.",
			);
		}
	}
	const botao = (
		<>
			<Share2 aria-hidden="true" size={16} />
			Compartilhar
		</>
	);
	return (
		<>
			{noAparelho ?
				<button type="button" className={className} onClick={compartilhar}>
					{botao}
				</button>
			:	<DropdownMenu
					// Sem modal, como o menu Aparência: o modal esconde dos leitores de tela uma página
					// que continua com o foco possível.
					modal={false}
					onOpenChange={(aberto) => {
						if (aberto) setMensagem("");
					}}
				>
					<DropdownMenuTrigger asChild>
						<button type="button" className={className}>
							{botao}
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<ItemWhatsApp texto={texto} />
						<DropdownMenuItem onSelect={copiar}>
							<Link2 aria-hidden="true" />
							Copiar link
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			}
			<p className="crm-compartilhar-aviso" role="status">
				{mensagem}
			</p>
		</>
	);
}
