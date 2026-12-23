import { REGISTRATION_GUARANTEES } from "@crm/shared";

import type { RegistrationLinkRecord } from "@crm/shared";

/** Guarantee a tenant offers, as the API names it. */
export type Garantia = NonNullable<RegistrationLinkRecord["modalidade"]>;

const ROTULOS: Record<Garantia, string> = {
	fiador: "Fiador",
	fianca_aluguel: "Fiança de aluguel",
	caucao: "Caução",
};

/**
 * Picker of the guarantee the tenant offers.
 *
 * @param props - Component props.
 * @param props.valor - Chosen guarantee.
 * @param props.aoEscolher - Receives the choice.
 *
 * @returns The rendered field.
 */
export default function SeletorGarantia({
	valor,
	aoEscolher,
}: {
	valor: Garantia;
	aoEscolher: (garantia: Garantia) => void;
}) {
	return (
		<label className="crm-field">
			Garantia do locatário
			<select
				value={valor}
				onChange={(evento) => {
					const escolhida = REGISTRATION_GUARANTEES.find((opcao) => opcao === evento.target.value);
					if (escolhida) aoEscolher(escolhida);
				}}
			>
				{REGISTRATION_GUARANTEES.map((opcao) => (
					<option key={opcao} value={opcao}>
						{ROTULOS[opcao]}
					</option>
				))}
			</select>
		</label>
	);
}
