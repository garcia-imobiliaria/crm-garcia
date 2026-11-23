import { agreementSettingsResponse, formOptionsResponse } from "@crm/shared";

import ContratoEditor from "@/app/components/ContratoEditor";
import ContratoExternoEditor from "@/app/components/ContratoExternoEditor";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import type { AgreementKind } from "@crm/shared";

import type { ParametrosBusca } from "@/lib/tipos";

/**
 * New contract: the rental form, the sale form for heirs, or an external contract (file attached).
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function Pagina({ searchParams }: { searchParams: Promise<ParametrosBusca> }) {
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const parametros = await searchParams;
	const modalidade: AgreementKind =
		parametros.modalidade === "venda" || parametros.modalidade === "temporada" ?
			parametros.modalidade
		:	"locacao";
	const [config, opcoes] = await Promise.all([
		buscarApiObrigatoria("/contratos/configuracao", agreementSettingsResponse),
		buscarApiObrigatoria("/opcoes-cadastro", formOptionsResponse),
	]);
	const gestor = ["administrador", "gerente"].includes(usuario.perfil);
	return (
		<main>
			{modalidade !== "locacao" ?
				<ContratoExternoEditor
					modalidade={modalidade}
					externo={parametros.externo === "1" || modalidade === "temporada"}
					opcoes={opcoes}
				/>
			:	<ContratoEditor
					config={config.dados}
					opcoes={opcoes}
					gestor={gestor}
					externo={parametros.externo === "1"}
				/>
			}
		</main>
	);
}
