import { cookies } from "next/headers";

import { requestCountsResponse } from "@crm/shared";

import { buscarApi, obterUsuario } from "@/lib/api-server";
import { densidadeAtual } from "@/lib/densidade-servidor";
import { COOKIE_MENU, menuAbertoDoCookie } from "@/lib/menu-lateral";
import { temaAtual } from "@/lib/tema-servidor";
import { NOVIDADES, VERSAO } from "@/lib/versao";

import AvisoNovidades from "./AvisoNovidades";
import AvisosVistaRua from "./AvisosVistaRua";
import MenuPainel from "./MenuPainel";

/**
 * Panel header: loads the user, the menu state this browser chose and the number of requests shown
 * in the menu: for management, those waiting for a decision; for a broker, the new decisions.
 *
 * @returns The rendered element.
 */
export default async function CabecalhoPainel() {
	const usuario = await obterUsuario();
	const [contagens, tema, densidade, cookiesDoNavegador] = await Promise.all([
		["administrador", "gerente", "corretor"].includes(usuario.perfil) ?
			buscarApi("/solicitacoes/contagens", requestCountsResponse)
		:	null,
		temaAtual(),
		densidadeAtual(),
		cookies(),
	]);
	const parte = usuario.perfil === "corretor" ? "novas" : "pendentes";
	const solicitacoes =
		contagens ? contagens.dados.edicao[parte] + contagens.dados.exclusao[parte] : 0;
	return (
		<>
			<AvisoNovidades versao={VERSAO} novidades={NOVIDADES} />
			<MenuPainel
				usuario={usuario}
				perfil={usuario.perfil}
				solicitacoes={solicitacoes}
				aparencia={{ tema, densidade }}
				aberto={menuAbertoDoCookie(cookiesDoNavegador.get(COOKIE_MENU)?.value)}
			/>
			<header className="crm-topbar">
				{usuario.perfil === "administrador" && <AvisosVistaRua />}
			</header>
		</>
	);
}
