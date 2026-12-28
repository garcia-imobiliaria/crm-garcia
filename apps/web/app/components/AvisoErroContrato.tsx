import Link from "next/link";

import type { ErroApi } from "@/lib/api-client";

/**
 * Why a contract was not saved, with a link to the one that already occupies the property. It opens
 * in another tab: the form keeps what was typed.
 *
 * @param props - Component props.
 * @param props.erro - Message for the person; empty renders nothing.
 * @param props.existente - Contract that occupies the property, when the person may see it.
 *
 * @returns The rendered element.
 */
export default function AvisoErroContrato({
	erro,
	existente,
}: {
	erro: string;
	existente: ErroApi["contratoExistente"];
}) {
	if (!erro) return null;
	return (
		<p role="alert" className="crm-error-banner">
			{erro}
			{existente && (
				<>
					{" "}
					<Link href={`/contratos/${existente.id}`} target="_blank" prefetch={false}>
						Abrir contrato em nova aba
					</Link>
				</>
			)}
		</p>
	);
}
