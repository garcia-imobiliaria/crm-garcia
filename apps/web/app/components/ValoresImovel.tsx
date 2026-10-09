import type { Imovel } from "@/lib/tipos";
import { formatarValor } from "@/lib/formatacao";
import { finalidadesDoImovel } from "@/lib/finalidades";

// Somente finalidades ativas são anunciadas; preços antigos continuam no cadastro.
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
