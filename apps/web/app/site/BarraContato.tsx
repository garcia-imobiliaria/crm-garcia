import { contato } from "@/lib/vitrine";

/**
 * Contact buttons fixed at the bottom of the screen, on phones only.
 *
 * @param props - Component props.
 * @param props.mensagem - WhatsApp message; without it, the general one.
 *
 * @returns The rendered element.
 */
export default function BarraContato({ mensagem }: { mensagem?: string }) {
	return (
		<nav className="g-contact-bar" aria-label="Contato rápido">
			<a className="g-button" href={contato(mensagem)} target="_blank" rel="noopener noreferrer">
				Chamar no WhatsApp
			</a>
			<a className="g-contact-bar-call" href="tel:+558332264440">
				Ligar
			</a>
		</nav>
	);
}
