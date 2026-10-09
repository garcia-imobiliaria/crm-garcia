import type { Imovel } from "@/lib/tipos";

export function formatarValor(valor?: number | string | null) {
	if (valor === null || valor === undefined || valor === "") return null;
	return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
		Number(valor),
	);
}

export function obterStatusImovel(imovel: Pick<Imovel, "ativo" | "status">) {
	return imovel.ativo === false && imovel.status === "disponivel" ? "inativo" : imovel.status;
}
