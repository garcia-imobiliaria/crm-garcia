import type { Imovel } from "@/lib/tipos";

/**
 * Formats an amount as Brazilian reais.
 *
 * @param valor - Amount as number or numeric text.
 *
 * @returns The formatted amount, or null when there is none.
 */
export function formatarValor(valor?: number | string | null) {
	if (valor === null || valor === undefined || valor === "") return null;
	return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
		Number(valor),
	);
}

/**
 * Status shown for a property: an inactive available property shows as inactive.
 *
 * @param imovel - Active flag and status.
 *
 * @returns The status to display.
 */
export function obterStatusImovel(imovel: Pick<Imovel, "ativo" | "status">) {
	return imovel.ativo === false && imovel.status === "disponivel" ? "inativo" : imovel.status;
}

/**
 * Area of a property in pt-BR format: usable area, or total area when there is none.
 *
 * @param imovel - Areas as numbers or numeric text.
 * @param imovel.area_util - Usable area in m².
 * @param imovel.area_total - Total area in m².
 *
 * @returns The area without the unit, such as `14.714,97`, or null when there is none.
 */
export function formatarArea(imovel: {
	area_util?: number | string | null;
	area_total?: number | string | null;
}) {
	const area = Number(imovel.area_util || imovel.area_total);
	return area ? area.toLocaleString("pt-BR") : null;
}

/**
 * Area with its unit, for a file where a missing one shows as a dash.
 *
 * @param area - Area in m², as number or numeric text.
 *
 * @returns The area such as `5.586,33 m²`, or `—` when there is none.
 */
export function textoDaArea(area?: number | string | null) {
	return area === null || area === undefined ? "—" : `${Number(area).toLocaleString("pt-BR")} m²`;
}
