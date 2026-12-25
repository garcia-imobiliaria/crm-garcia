"use client";

import { useEffect, useId, useRef } from "react";

/**
 * Modal that asks before photos are removed. It opens on mount, starts on "Cancelar" and closes
 * with Esc.
 *
 * @param props - Component props.
 * @param props.quantidade - How many photos would be removed.
 * @param props.onConfirmar - Removes them.
 * @param props.onCancelar - Keeps them.
 *
 * @returns The rendered element.
 */
export default function ConfirmarExclusaoFotos({
	quantidade,
	onConfirmar,
	onCancelar,
}: {
	quantidade: number;
	onConfirmar: () => void;
	onCancelar: () => void;
}) {
	const dialog = useRef<HTMLDialogElement>(null),
		cancelar = useRef<HTMLButtonElement>(null),
		titulo = useId();
	useEffect(() => {
		const dialogo = dialog.current;
		if (dialogo && !dialogo.open) dialogo.showModal();
		cancelar.current?.focus();
		return () => {
			dialogo?.close();
		};
	}, []);
	return (
		<dialog
			ref={dialog}
			className="crm-media-confirm"
			aria-labelledby={titulo}
			onCancel={(evento) => {
				evento.preventDefault();
				onCancelar();
			}}
		>
			<h2 id={titulo}>Excluir {quantidade} foto(s)?</h2>
			<p>Esta ação remove as fotos da galeria.</p>
			<div>
				<button ref={cancelar} type="button" className="crm-secondary" onClick={onCancelar}>
					Cancelar
				</button>
				<button type="button" className="crm-danger-button" onClick={onConfirmar}>
					Confirmar exclusão
				</button>
			</div>
		</dialog>
	);
}
