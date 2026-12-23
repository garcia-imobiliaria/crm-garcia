"use client";

import { useState } from "react";

/**
 * Button that copies the full address of a link de ficha.
 *
 * @param props - Component props.
 * @param props.url - Path of the link, from the API.
 *
 * @returns The rendered button.
 */
export default function CopiarLink({ url }: { url: string }) {
	const [copiado, setCopiado] = useState(false);
	return (
		<button
			type="button"
			className="crm-secondary"
			onClick={async () => {
				await navigator.clipboard.writeText(`${window.location.origin}${url}`);
				setCopiado(true);
			}}
		>
			{copiado ? "Copiado" : "Copiar link"}
		</button>
	);
}
