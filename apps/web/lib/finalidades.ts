export const FINALIDADES = [
	{ codigo: "venda", nome: "Venda", campo: "valor_venda", rotuloValor: "Valor de venda" },
	{ codigo: "aluguel", nome: "Aluguel", campo: "valor_aluguel", rotuloValor: "Valor de aluguel" },
	{
		codigo: "temporada",
		nome: "Temporada",
		campo: "valor_temporada",
		rotuloValor: "Diária de referência",
	},
];

/**
 * Modalities contained in a stored purpose such as `venda_aluguel`.
 *
 * @param finalidade - Stored purpose.
 *
 * @returns The matching modalities, in display order.
 */
export function finalidadesDoImovel(finalidade?: string | null) {
	const codigos = (finalidade || "").split("_");
	return FINALIDADES.filter((item) => codigos.includes(item.codigo));
}
