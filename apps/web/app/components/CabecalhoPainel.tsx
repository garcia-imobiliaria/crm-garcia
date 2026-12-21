import { deletionRequestListResponse, editRequestListResponse } from "@crm/shared";

import { buscarApi, obterUsuario } from "@/lib/api-server";
import { temaAtual } from "@/lib/tema-servidor";
import { NOVIDADES, VERSAO } from "@/lib/versao";

import AvisoNovidades from "./AvisoNovidades";
import AvisosVistaRua from "./AvisosVistaRua";
import MenuPainel from "./MenuPainel";

/**
 * Panel header: loads the user and, for roles that review requests, the pending counts shown in the menu.
 *
 * @returns The rendered element.
 */
export default async function CabecalhoPainel() {
	const usuario = await obterUsuario();
	const [[pedidos, exclusoes], tema] = await Promise.all([
		["administrador", "gerente", "corretor"].includes(usuario.perfil) ?
			Promise.all([
				buscarApi("/solicitacoes-edicao", editRequestListResponse),
				buscarApi("/solicitacoes-exclusao", deletionRequestListResponse),
			])
		:	Promise.resolve([]),
		temaAtual(),
	]);
	return (
		<>
			<AvisoNovidades versao={VERSAO} novidades={NOVIDADES} />
			<MenuPainel
				usuario={usuario}
				perfil={usuario.perfil}
				pendentes={pedidos?.total || 0}
				exclusoes={exclusoes?.total || 0}
				tema={tema}
			/>
			<header className="crm-topbar">
				{usuario.perfil === "administrador" && <AvisosVistaRua />}
			</header>
		</>
	);
}
