"use client";

import { ajustarNacionalidade, opcoesNacionalidade } from "@/lib/nacionalidade";

import SeletorBusca from "./SeletorBusca";

/**
 * Nationality field of contacts and contract parties: a searchable list of suggestions that also
 * accepts any other text.
 *
 * @param props - Component props.
 * @param props.valor - Current nationality.
 * @param props.tratamento - `masculino` or `feminino`, which picks the form of the suggestions.
 * @param props.onChange - Receives the chosen or typed nationality, trimmed and capitalized.
 *
 * @returns The rendered element.
 */
export default function NacionalidadeCampo({
	valor,
	tratamento,
	onChange,
}: {
	valor: string;
	tratamento: string;
	onChange: (valor: string) => void;
}) {
	return (
		<SeletorBusca
			label="Nacionalidade"
			valor={valor}
			opcoes={opcoesNacionalidade(tratamento)}
			aceitarNovo
			placeholder="Pesquisar ou escrever nacionalidade…"
			onChange={(escolhida) => onChange(ajustarNacionalidade(escolhida, tratamento))}
		/>
	);
}
