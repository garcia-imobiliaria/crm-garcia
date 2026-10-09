import { formatarValor } from "@/lib/formatacao";
import { finalidadesDoImovel } from "@/lib/finalidades";

// Somente finalidades ativas são anunciadas; preços antigos continuam no cadastro.
export default function ValoresImovel({ imovel }) {
	return finalidadesDoImovel(imovel.finalidade).map(({ codigo, nome, campo }) => (
		<p key={codigo}>
			{nome}: {formatarValor(imovel[campo]) || "Valor não informado"}
			{codigo === "temporada" && " / diária de referência"}
		</p>
	));
}
