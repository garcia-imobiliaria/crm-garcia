import Link from "next/link";
import { ownedPropertyResponse } from "@crm/shared";
import { exigirPerfil, buscarApiObrigatoria } from "@/lib/api-server";
import ImoveisProprios from "@/app/components/ImoveisProprios";

/** Management-only configuration of owners and properties counted as agency-owned. */
export default async function Pagina() {
	await exigirPerfil(["administrador", "gerente"]);
	const r = await buscarApiObrigatoria("/contratos/proprios", ownedPropertyResponse);
	return (
		<main>
			<Link href="/administracao" className="crm-secondary crm-back-button">
				← Voltar à administração
			</Link>
			<h1>Imóveis próprios</h1>
			<ImoveisProprios inicial={r.dados} />
		</main>
	);
}
