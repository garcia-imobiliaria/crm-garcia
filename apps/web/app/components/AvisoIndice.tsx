import { avisoDoIndice } from "@/lib/contrato";

/**
 * Warning under the readjustment index field when the generated contract won't carry the chosen
 * index. It only informs: saving is never blocked.
 *
 * @param props - Component props.
 * @param props.id - Element id, for the field's `aria-describedby`.
 * @param props.indice - Chosen index.
 *
 * @returns The warning, or nothing when the index reaches the document.
 */
export default function AvisoIndice({ id, indice }: { id: string; indice: string }) {
	const aviso = avisoDoIndice(indice);
	if (!aviso) return null;
	return (
		<p id={id} className="crm-field-warning">
			{aviso}
		</p>
	);
}
