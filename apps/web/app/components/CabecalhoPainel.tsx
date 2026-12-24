import { cookies } from "next/headers";

import { deletionRequestListResponse, editRequestListResponse } from "@crm/shared";

import { buscarApi, obterUsuario } from "@/lib/api-server";
import { densidadeAtual } from "@/lib/densidade-servidor";
import { COOKIE_MENU, menuAbertoDoCookie } from "@/lib/menu-lateral";
import { temaAtual } from "@/lib/tema-servidor";
import { NOVIDADES, VERSAO } from "@/lib/versao";

import AvisoNovidades from "./AvisoNovidades";
import AvisosVistaRua from "./AvisosVistaRua";
import MenuPainel from "./MenuPainel";

/**
 * Panel header: loads the user, the menu state this browser chose and, for roles that review
 * requests, the pending counts shown in the menu.
 *
 * @returns The rendered element.
 */
export default async function CabecalhoPainel() {
	const usuario = await obterUsuario();
	const [[pedidos, exclusoes], tema, densidade, cookiesDoNavegador] = await Promise.all([
		["administrador", "gerente", "corretor"].includes(usuario.perfil) ?
			Promise.all([
				buscarApi("/solicitacoes-edicao", editRequestListResponse),
				buscarApi("/solicitacoes-exclusao", deletionRequestListResponse),
			])
		:	Promise.resolve([]),
		temaAtual(),
		densidadeAtual(),
		cookies(),
	]);
	return (
		<>
			<AvisoNovidades versao={VERSAO} novidades={NOVIDADES} />
			<MenuPainel
				usuario={usuario}
				perfil={usuario.perfil}
				pendentes={pedidos?.total || 0}
				exclusoes={exclusoes?.total || 0}
				aparencia={{ tema, densidade }}
				aberto={menuAbertoDoCookie(cookiesDoNavegador.get(COOKIE_MENU)?.value)}
			/>
			<header className="crm-topbar">
				{usuario.perfil === "administrador" && <AvisosVistaRua />}
			</header>
		</>
	);
}
