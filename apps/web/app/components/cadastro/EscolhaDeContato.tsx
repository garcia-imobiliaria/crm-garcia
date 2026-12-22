"use client";

import type { ContatoCoincidente } from "./conflitos";

/**
 * Existing contacts that match a person of the envio: the same CPF or CNPJ (a duplicate, which
 * must be resolved) or the same phone or e-mail (similar, which may be the same person).
 *
 * @param props - Component props.
 * @param props.titulo - Whose data these are.
 * @param props.duplicados - Contacts with the same CPF or CNPJ.
 * @param props.semelhantes - Contacts with the same phone or e-mail.
 * @param props.escolhido - Contact id chosen, if any.
 * @param props.escolher - Records the choice (`undefined` creates a new contact).
 *
 * @returns The rendered fieldset, or nothing when no contact matches.
 */
export default function EscolhaDeContato({
	titulo,
	duplicados,
	semelhantes,
	escolhido,
	escolher,
}: {
	titulo: string;
	duplicados: ContatoCoincidente[];
	semelhantes: ContatoCoincidente[];
	escolhido: string | undefined;
	escolher: (contatoId: string | undefined) => void;
}) {
	if (!duplicados.length && !semelhantes.length) return null;
	return (
		<fieldset className="crm-ficha-grupo">
			<legend>{titulo}: contato existente</legend>
			{duplicados.length > 0 && (
				<p role="alert">
					Já existe um contato com o mesmo CPF ou CNPJ. Escolha qual deles recebe os dados.
				</p>
			)}
			{[...duplicados, ...semelhantes].map((contato) => (
				<label key={contato.id}>
					<input
						type="radio"
						name={`contato-${titulo}`}
						checked={escolhido === contato.id}
						onChange={() => escolher(contato.id)}
					/>{" "}
					{contato.nome}
					{duplicados.includes(contato) ? " (mesmo CPF ou CNPJ)" : " (mesmo telefone ou e-mail)"}
					{contato.cpf ? ` · CPF ${contato.cpf}` : ""}
				</label>
			))}
			{!duplicados.length && (
				<label>
					<input
						type="radio"
						name={`contato-${titulo}`}
						checked={escolhido === undefined}
						onChange={() => escolher(undefined)}
					/>{" "}
					Criar um contato novo
				</label>
			)}
		</fieldset>
	);
}
