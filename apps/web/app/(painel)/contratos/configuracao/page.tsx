import { agreementSettingsResponse } from "@crm/shared";

import ConfiguracaoContrato from "@/app/components/ConfiguracaoContrato";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import type { ParametrosBusca } from "@/lib/tipos";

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
	const parametros = await searchParams;
	const resposta = await buscarApiObrigatoria("/contratos/configuracao", agreementSettingsResponse);
	return (
		<main>
			<ConfiguracaoContrato
				inicial={resposta.dados}
				modalidade={typeof parametros.modalidade === "string" ? parametros.modalidade : undefined}
			/>
		</main>
	);
}
