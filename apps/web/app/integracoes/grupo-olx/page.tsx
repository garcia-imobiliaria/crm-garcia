import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import GrupoOlx from "@/app/components/GrupoOlx";
import { buscarApi, exigirPerfil } from "@/lib/api-server";

import { olxFeedResponse } from "@crm/shared";
export default async function PaginaGrupoOlx() {
	await exigirPerfil(["administrador", "gerente"]);
	const resposta = await buscarApi("/integracoes/grupo-olx", olxFeedResponse);
	return (
		<>
			<CabecalhoPainel />
			<main>
				<GrupoOlx inicial={resposta!.dados} />
			</main>
		</>
	);
}
