import Link from "next/link";

import type { Trecho } from "@/lib/novidades";

/**
 * The pieces of a line of `NOVIDADES.md` as elements. Text goes through React, so raw HTML in the
 * file shows as text.
 *
 * @param props - Component props.
 * @param props.trechos - Pieces read by `lerTrechos`.
 *
 * @returns The elements, in order.
 */
export default function TrechosNovidade({ trechos }: { trechos: Trecho[] }) {
	return trechos.map((trecho, posicao) => {
		switch (trecho.tipo) {
			case "codigo": {
				return <code key={posicao}>{trecho.texto}</code>;
			}
			case "negrito": {
				return (
					<strong key={posicao}>
						<TrechosNovidade trechos={trecho.trechos} />
					</strong>
				);
			}
			case "link": {
				return (
					<Link key={posicao} href={trecho.rota}>
						<TrechosNovidade trechos={trecho.trechos} />
					</Link>
				);
			}
			default: {
				return trecho.texto;
			}
		}
	});
}
