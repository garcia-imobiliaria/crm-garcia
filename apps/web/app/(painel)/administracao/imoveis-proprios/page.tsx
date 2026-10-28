import Link from "next/link";

import { ownedPropertyResponse } from "@crm/shared";

import ImoveisProprios from "@/app/components/ImoveisProprios";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

/**
 * Management-only configuration of owners and properties counted as agency-owned.
 *
 * @returns The page.
 */
export default async function Pagina() {
	await exigirPerfil(["administrador", "gerente"]);
	const resposta = await buscarApiObrigatoria("/contratos/proprios", ownedPropertyResponse);
	return (
		<main>
			<Link href="/administracao" className="crm-secondary crm-back-button">
				← Voltar à administração
			</Link>
			<h1>Imóveis próprios</h1>
			<ImoveisProprios inicial={resposta.dados} />
		</main>
	);
}
