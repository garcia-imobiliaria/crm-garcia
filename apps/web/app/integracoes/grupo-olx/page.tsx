import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import GrupoOlx from "@/app/components/GrupoOlx";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import { olxFeedResponse } from "@crm/shared";
export default async function PaginaGrupoOlx() {
	await exigirPerfil(["administrador", "gerente"]);
	const resposta = await buscarApiObrigatoria("/integracoes/grupo-olx", olxFeedResponse);
	return (
		<>
			<CabecalhoPainel />
			<main>
				<GrupoOlx inicial={resposta.dados} />
			</main>
		</>
	);
}
