import { explicacaoDoIndice } from "@/lib/contrato";

/**
 * Text under the readjustment index field, saying what the contract will state when the choice
 * isn't a single index.
 *
 * @param props - Component props.
 * @param props.id - Element id, for the field's `aria-describedby`.
 * @param props.indice - Chosen index.
 *
 * @returns The explanation, or nothing for a single index.
 */
export default function ExplicacaoIndice({ id, indice }: { id: string; indice: string }) {
	const explicacao = explicacaoDoIndice(indice);
	if (!explicacao) return null;
	return (
		<p id={id} className="crm-field-hint">
			{explicacao}
		</p>
	);
}
