/**
 * Result of the last action of the photo gallery. It sticks to the bottom of the screen while the
 * gallery is in view, and its live regions stay mounted so screen readers announce changes.
 *
 * @param props - Component props.
 * @param props.mensagem - Progress or success text.
 * @param props.erro - What went wrong, if anything.
 * @param props.onFechar - Dismisses both.
 *
 * @returns The rendered element.
 */
export default function AvisoGaleria({
	mensagem,
	erro,
	onFechar,
}: {
	mensagem: string;
	erro: string;
	onFechar: () => void;
}) {
	return (
		<div className={mensagem || erro ? "crm-media-aviso" : undefined}>
			<div>
				<div role="status" className="text-(--texto-1447e6)">
					{mensagem}
				</div>
				<div role="alert" className="text-(--texto-bd0913)">
					{erro}
				</div>
			</div>
			{(mensagem || erro) && (
				<button type="button" aria-label="Fechar aviso" onClick={onFechar}>
					×
				</button>
			)}
		</div>
	);
}
