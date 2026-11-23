import { ADMINISTRATION_PAYMENTS } from "@crm/shared";

const NOMES: Record<(typeof ADMINISTRATION_PAYMENTS)[number], string> = {
	transferencia: "Transferência bancária",
	pix: "Pix",
	dinheiro: "Dinheiro",
	cheque: "Cheque",
	boleto: "Boleto",
};

/**
 * Selects the owners' payout independently from the tenant's payment method.
 *
 * @param props - Component props.
 * @param props.value - Selected method.
 * @param props.onChange - Receives the new method.
 *
 * @returns The rendered element.
 */
export default function MetodoRepasse({
	value,
	onChange,
}: {
	value: string;
	onChange: (value: string) => void;
}) {
	return (
		<div className="crm-form-grid">
			<label className="crm-field">
				Método de repasse
				<select value={value} onChange={(evento) => onChange(evento.target.value)}>
					{ADMINISTRATION_PAYMENTS.map((metodo) => (
						<option key={metodo} value={metodo}>
							{NOMES[metodo]}
						</option>
					))}
				</select>
			</label>
		</div>
	);
}
