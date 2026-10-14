import { notFound } from "next/navigation";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import ContratoEditor from "@/app/components/ContratoEditor";
import ContratoExternoEditor from "@/app/components/ContratoExternoEditor";
import { buscarApi, buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import {
	agreementDetailResponse,
	agreementSettingsResponse,
	formOptionsResponse,
} from "@crm/shared";

/**
 * Edit a contract: the form that matches its modality, or the external contract's data.
 *
 * @param props - Page props.
 * @param props.params - Route parameters.
 *
 * @returns The page.
 */
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const { id } = await params;
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	const [config, opcoes, r] = await Promise.all([
		buscarApiObrigatoria("/contratos/configuracao", agreementSettingsResponse),
		buscarApiObrigatoria("/opcoes-cadastro", formOptionsResponse),
		buscarApi(`/contratos/${id}`, agreementDetailResponse),
	]);
	if (!r) notFound();
	const d = r.dados.dados;
	const gestor = ["administrador", "gerente"].includes(usuario.perfil);
	return (
		<>
			<CabecalhoPainel />
			<main>
				{d.externo || d.modalidade === "venda" ? (
					<ContratoExternoEditor
						modalidade={d.modalidade}
						externo={d.externo}
						opcoes={opcoes}
						inicial={r.dados}
					/>
				) : (
					<ContratoEditor config={config.dados} opcoes={opcoes} gestor={gestor} inicial={r.dados} />
				)}
			</main>
		</>
	);
}
