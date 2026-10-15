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
