import { notFound } from "next/navigation";

import {
	agreementDetailResponse,
	agreementSettingsResponse,
	formOptionsResponse,
} from "@crm/shared";

import ContratoEditor from "@/app/components/ContratoEditor";
import ContratoExternoEditor from "@/app/components/ContratoExternoEditor";
import { buscarApi, buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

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
	const [config, opcoes, resposta] = await Promise.all([
		buscarApiObrigatoria("/contratos/configuracao", agreementSettingsResponse),
		buscarApiObrigatoria("/opcoes-cadastro", formOptionsResponse),
		buscarApi(`/contratos/${id}`, agreementDetailResponse),
	]);
	if (!resposta) notFound();
	const dados = resposta.dados.dados;
	const gestor = ["administrador", "gerente"].includes(usuario.perfil);
	return (
		<main>
			{dados.externo || dados.modalidade === "venda" ?
				<ContratoExternoEditor
					modalidade={dados.modalidade}
					externo={dados.externo}
					opcoes={opcoes}
					inicial={resposta.dados}
				/>
			:	<ContratoEditor
					config={config.dados}
					opcoes={opcoes}
					gestor={gestor}
					inicial={resposta.dados}
				/>
			}
		</main>
	);
}
