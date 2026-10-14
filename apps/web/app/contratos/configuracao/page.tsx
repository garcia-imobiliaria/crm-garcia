import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import ConfiguracaoContrato from "@/app/components/ConfiguracaoContrato";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import type { ParametrosBusca } from "@/lib/tipos";
import { agreementSettingsResponse } from "@crm/shared";

/**
 * Default settings of the rental contracts, for management.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function Pagina({ searchParams }: { searchParams: Promise<ParametrosBusca> }) {
	await exigirPerfil(["administrador", "gerente"]);
	const q = await searchParams;
	const r = await buscarApiObrigatoria("/contratos/configuracao", agreementSettingsResponse);
	return (
		<>
			<CabecalhoPainel />
			<main>
				<ConfiguracaoContrato
					inicial={r.dados}
					modalidade={typeof q.modalidade === "string" ? q.modalidade : undefined}
				/>
			</main>
		</>
	);
}
