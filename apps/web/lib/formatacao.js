export function formatarValor(valor) {
	if (valor === null || valor === undefined || valor === "") return null;
	return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
		Number(valor),
	);
}

export function obterStatusImovel(imovel) {
	return imovel.ativo === false && imovel.status === "disponivel" ? "inativo" : imovel.status;
}
