import { editRequestListResponse, featureCatalogResponse } from "@crm/shared";

import { ListaSolicitacoes, recorteDaLista } from "@/app/components/ListaSolicitacoes";
import { buscarApi, buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import { mudancasDoPedido, nomesDasCaracteristicas } from "@/lib/campos-imovel";

import type { ParametrosBusca } from "@/lib/tipos";

/**
 * Edit requests with the changed fields, filtered by status.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function SolicitacoesEdicao({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	const { perfil } = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const params = await searchParams;
	const recorte = recorteDaLista(params, perfil);
	const [resultado, caracteristicas] = await Promise.all([
		buscarApiObrigatoria(
			`/solicitacoes-edicao?status=${recorte.status}&page=${recorte.page}`,
			editRequestListResponse,
		),
		buscarApi("/caracteristicas", featureCatalogResponse),
	]);
	const catalogo = nomesDasCaracteristicas(caracteristicas?.dados ?? []);
	return (
		<ListaSolicitacoes
			tipo="edicao"
			perfil={perfil}
			recorte={recorte}
			resultado={resultado}
			aviso={
				params.enviado === "1" && (
					<p role="status" className="crm-notice">
						Solicitação enviada. Suas alterações aguardam a análise da gestão.
					</p>
				)
			}
			corpo={(solicitacao) => (
				<div className="crm-change-list">
					{mudancasDoPedido(solicitacao.alteracoes, solicitacao.base, catalogo).map((mudanca) => (
						<div key={mudanca.campo} className="crm-change">
							<strong>{mudanca.rotulo}</strong>
							<div>
								<small>{mudanca.retirar ? "RETIRAR" : "NO MOMENTO DA SOLICITAÇÃO"}</small>
								<p>{mudanca.retirar ? mudanca.retirar.join(", ") || "Nada" : mudanca.antes}</p>
							</div>
							<div>
								<small>{mudanca.incluir ? "INCLUIR" : "ALTERAÇÃO PROPOSTA"}</small>
								<p>{mudanca.incluir ? mudanca.incluir.join(", ") || "Nada" : mudanca.depois}</p>
							</div>
						</div>
					))}
				</div>
			)}
		/>
	);
}
