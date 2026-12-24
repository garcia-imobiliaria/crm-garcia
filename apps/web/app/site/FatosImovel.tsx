import { contagemExibida } from "@/lib/contagem";
import { formatarArea } from "@/lib/formatacao";

import type { ImovelVitrine } from "@/lib/tipos";

const paths: Record<string, string> = {
	area: "M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5 M4 4l16 16",
	quartos: "M3 18V7 M21 18V11H3 M6 11V7h6v4 M12 7h6a3 3 0 0 1 3 3 M3 16h18",
	banheiros: "M3 12h18l-2 7H5z M6 19v2 M18 19v2 M5 12V5a2 2 0 0 1 4 0 M8 6h3",
	suites: "M3 18V9h18v9 M3 15h18 M6 9V6h5v3 M13 9V6h5v3 M18 2l1 1 2-2",
	vagas:
		"M4 17H2v-6l3-6h14l3 6v6h-2 M4 17v3 M20 17v3 M2 12h20 M5 15h2 M17 15h2 M6 5l-2 7 M18 5l2 7",
};

/**
 * Area, bedrooms, suites, bathrooms and parking of a showcase card.
 *
 * @param props - Component props.
 * @param props.imovel - Showcase property.
 *
 * @returns The rendered element.
 */
export default function FatosImovel({ imovel: imovel }: { imovel: ImovelVitrine }) {
	const area = formatarArea(imovel);
	return (
		<div className="g-facts">
			{(
				[
					["area", `${area ?? "—"} m²`, "Área"],
					["quartos", contagemExibida(imovel.quartos, "oculta"), "Quartos"],
					["suites", contagemExibida(imovel.suites, "oculta"), "Suítes"],
					["banheiros", contagemExibida(imovel.banheiros, "oculta"), "Banheiros"],
					["vagas", contagemExibida(imovel.vagas_garagem, "oculta"), "Vagas"],
				] as const
			)
				.filter(([, valor]) => valor !== null)
				.map(([chave, valor, rotulo]) => (
					<span key={chave} title={`${rotulo}: ${valor}`} aria-label={`${rotulo}: ${valor}`}>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="1.5"
							strokeLinecap="round"
							strokeLinejoin="round"
							aria-hidden="true"
						>
							<path d={paths[chave]} />
						</svg>
						{valor}
					</span>
				))}
		</div>
	);
}
