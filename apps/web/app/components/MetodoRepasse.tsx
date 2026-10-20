import { ADMINISTRATION_PAYMENTS } from "@crm/shared";
const NOMES: Record<(typeof ADMINISTRATION_PAYMENTS)[number], string> = {
	transferencia: "Transferência bancária",
	pix: "Pix",
	dinheiro: "Dinheiro",
	cheque: "Cheque",
	boleto: "Boleto",
};

/** Selects the owners' payout independently from the tenant's payment method. */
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
				<select value={value} onChange={(e) => onChange(e.target.value)}>
					{ADMINISTRATION_PAYMENTS.map((v) => (
						<option key={v} value={v}>
							{NOMES[v]}
						</option>
					))}
				</select>
			</label>
		</div>
	);
}
