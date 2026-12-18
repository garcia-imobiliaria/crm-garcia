"use client";

import type { Conflito } from "./conflitos";

/**
 * Side by side values of the fields where the ficha and the contact disagree; the reviewer picks
 * the right one of each.
 *
 * @param props - Component props.
 * @param props.titulo - Whose data these are (the person or the spouse).
 * @param props.conflitos - Fields in conflict.
 * @param props.escolhas - Chosen value by field path.
 * @param props.escolher - Records a choice.
 *
 * @returns The rendered fieldset.
 */
export default function ConflitosRevisao({
	titulo,
	conflitos,
	escolhas,
	escolher,
}: {
	titulo: string;
	conflitos: Conflito[];
	escolhas: Record<string, string>;
	escolher: (campo: string, valor: string) => void;
}) {
	if (!conflitos.length) return null;
	return (
		<fieldset className="crm-ficha-grupo">
			<legend>{titulo}: escolha o dado correto</legend>
			{conflitos.map(({ campo, daFicha, doContato }) => (
				<div key={campo} role="radiogroup" aria-label={campo}>
					<strong>{campo}</strong>
					{[
						["Do contato", doContato],
						["Da ficha", daFicha],
					].map(([origem, valor]) => (
						<label key={origem}>
							<input
								type="radio"
								name={`${titulo}-${campo}`}
								checked={escolhas[campo] === valor}
								onChange={() => escolher(campo, valor ?? "")}
							/>{" "}
							{origem}: {valor}
						</label>
					))}
				</div>
			))}
		</fieldset>
	);
}
