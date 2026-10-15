import GrupoOlx from "@/app/components/GrupoOlx";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import { olxFeedResponse } from "@crm/shared";

/**
 * OLX feed check page.
 *
 * @returns The page.
 */
export default async function PaginaGrupoOlx() {
	await exigirPerfil(["administrador", "gerente"]);
	const resposta = await buscarApiObrigatoria("/integracoes/grupo-olx", olxFeedResponse);
	return (
		<main>
			<GrupoOlx inicial={resposta.dados} />
		</main>
	);
}
