import { finalidadesDoImovel } from "@/lib/finalidades";
import { formatarValor } from "@/lib/formatacao";

import type { Imovel } from "@/lib/tipos";

/**
 * Prices of the active modalities; prices of inactive ones stay stored but are not shown.
 *
 * @param props - Component props.
 * @param props.imovel - Property being shown.
 *
 * @returns One line per active modality.
 */
export default function ValoresImovel({ imovel }: { imovel: Imovel }) {
	const valores: Record<string, unknown> = imovel;
	return finalidadesDoImovel(imovel.finalidade).map(({ codigo, nome, campo }) => (
		<p key={codigo}>
			{nome}:{" "}
			{formatarValor(valores[campo] as number | string | null | undefined) || "Valor não informado"}
			{codigo === "temporada" && " / diária de referência"}
		</p>
	));
}
