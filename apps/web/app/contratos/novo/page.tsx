import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import ContratoEditor from "@/app/components/ContratoEditor";
import ContratoExternoEditor from "@/app/components/ContratoExternoEditor";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import type { ParametrosBusca } from "@/lib/tipos";
import { agreementSettingsResponse, formOptionsResponse, type AgreementKind } from "@crm/shared";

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
	const q = await searchParams;
	const modalidade: AgreementKind =
		q.modalidade === "venda" || q.modalidade === "temporada" ? q.modalidade : "locacao";
	const [config, opcoes] = await Promise.all([
		buscarApiObrigatoria("/contratos/configuracao", agreementSettingsResponse),
		buscarApiObrigatoria("/opcoes-cadastro", formOptionsResponse),
	]);
	const gestor = ["administrador", "gerente"].includes(usuario.perfil);
	return (
		<>
			<CabecalhoPainel />
			<main>
				{q.externo === "1" || modalidade !== "locacao" ? (
					<ContratoExternoEditor
						modalidade={modalidade}
						externo={q.externo === "1" || modalidade === "temporada"}
						opcoes={opcoes}
					/>
				) : (
					<ContratoEditor config={config.dados} opcoes={opcoes} gestor={gestor} />
				)}
			</main>
		</>
	);
}
