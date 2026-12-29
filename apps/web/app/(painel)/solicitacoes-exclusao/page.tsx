import { deletionRequestListResponse } from "@crm/shared";

import { ListaSolicitacoes, recorteDaLista } from "@/app/components/ListaSolicitacoes";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import type { ParametrosBusca } from "@/lib/tipos";

/**
 * Deletion requests, filtered by status.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function SolicitacoesExclusao({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	const { perfil } = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const recorte = recorteDaLista(await searchParams, perfil);
	const resultado = await buscarApiObrigatoria(
		`/solicitacoes-exclusao?status=${recorte.status}&page=${recorte.page}`,
		deletionRequestListResponse,
	);
	return (
		<ListaSolicitacoes
			tipo="exclusao"
			perfil={perfil}
			recorte={recorte}
			resultado={resultado}
			corpo={(solicitacao) => (
				<div className="crm-request-reason">
					<strong>Motivo da solicitação</strong>
					<p>{solicitacao.motivo ?? "Sem motivo informado"}</p>
					<small>Imóvel {solicitacao.codigo_referencia}</small>
				</div>
			)}
		/>
	);
}
