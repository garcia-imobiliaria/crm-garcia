import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import GrupoOlx from "@/app/components/GrupoOlx";
import { buscarApi, exigirPerfil } from "@/lib/api-server";
import type { DadosGrupoOlx } from "@/app/components/tipos";
import type { RespostaDados } from "@/lib/tipos";
export default async function PaginaGrupoOlx() {
	await exigirPerfil(["administrador", "gerente"]);
	const resposta = await buscarApi<RespostaDados<DadosGrupoOlx>>("/integracoes/grupo-olx");
	return (
		<>
			<CabecalhoPainel />
			<main>
				<GrupoOlx inicial={resposta!.dados} />
			</main>
		</>
	);
}
