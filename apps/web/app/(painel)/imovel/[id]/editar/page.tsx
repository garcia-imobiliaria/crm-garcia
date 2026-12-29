// app/imovel/[id]/editar/page.js
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
	agreementDetailResponse,
	featureCatalogResponse,
	formOptionsResponse,
	propertyDetailResponse,
} from "@crm/shared";

import ImovelForm from "@/app/components/ImovelForm";
import VistoriaEditor from "@/app/components/VistoriaEditor";
import { buscarApi, exigirPerfil } from "@/lib/api-server";

async function buscarImovel(id: string) {
	const dados = await buscarApi(`/imoveis/${id}`, propertyDetailResponse);
	return dados?.dados ?? null;
}

/**
 * Property edit page; brokers editing someone else's property send an edit request. With
 * `vistoria=1` it edits only the rooms and furniture the inspection checklist uses.
 *
 * @param props - Page props.
 * @param props.params - Route parameters; `id` is the record's UUID.
 * @param props.searchParams - `vistoria`, and the `contrato` and `modalidade` to return to.
 *
 * @returns The page.
 */
export default async function PaginaEditarImovel({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ vistoria?: string; contrato?: string; modalidade?: string }>;
}) {
	const { id } = await params;
	const consulta = await searchParams;
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	if (consulta.vistoria === "1" && consulta.contrato) {
		if (!/^[0-9a-f-]{36}$/i.test(consulta.contrato)) notFound();
		const contrato = await buscarApi(`/contratos/${consulta.contrato}`, agreementDetailResponse);
		if (!contrato || contrato.dados.dados.modalidade === "venda") notFound();
		if (contrato.dados.imovel_id !== id)
			redirect(
				`/imovel/${contrato.dados.imovel_id}/editar?vistoria=1&contrato=${contrato.dados.id}&modalidade=${contrato.dados.dados.modalidade}`,
			);
	}
	const [imovel, catalogo, opcoes] = await Promise.all([
		buscarImovel(id),
		buscarApi("/caracteristicas", featureCatalogResponse),
		buscarApi("/opcoes-cadastro", formOptionsResponse),
	]);
	if (!catalogo) throw new Error("Catálogo de características indisponível.");

	if (!imovel) {
		return (
			<main className="min-h-screen bg-(--fundo-f9fafb) p-8">
				<p className="text-(--texto-4a5565)">Imóvel não encontrado.</p>
			</main>
		);
	}

	if (consulta.vistoria === "1") {
		const retorno =
			consulta.contrato && /^[0-9a-f-]{36}$/i.test(consulta.contrato) ?
				`/contratos?modalidade=${consulta.modalidade === "temporada" ? "temporada" : "locacao"}&contrato=${consulta.contrato}`
			:	`/imovel/${id}`;
		return (
			<main className="min-h-screen bg-(--fundo-f9fafb) p-4 sm:p-8">
				<Link href={retorno} className="crm-back-link">
					← Voltar
				</Link>
				<h1 className="text-2xl font-bold text-(--texto-1e2939) mt-2 mb-6">
					Características para vistoria
				</h1>
				<VistoriaEditor imovel={imovel} catalogo={catalogo} retorno={retorno} />
			</main>
		);
	}

	const solicitarAprovacao = usuario.perfil === "corretor" && imovel.criado_por !== usuario.id;
	return (
		<main className="min-h-screen bg-(--fundo-f9fafb) p-4 sm:p-8">
			<Link href={`/imovel/${id}`} className="text-(--texto-155dfc) underline text-sm">
				← Voltar para o imóvel
			</Link>
			<h1 className="text-2xl font-bold text-(--texto-1e2939) mt-2 mb-6">Editar imóvel</h1>
			{solicitarAprovacao && imovel.pedidos_pendentes?.edicao ?
				<p className="crm-notice">
					Você já tem uma solicitação de alteração deste imóvel aguardando a gestão. Depois da
					decisão, você pode enviar outra.{" "}
					<Link href="/solicitacoes-edicao?status=pendente" className="underline">
						Ver a solicitação
					</Link>
				</p>
			:	<ImovelForm
					opcoes={opcoes ?? {}}
					imovelId={id}
					valoresIniciais={imovel}
					catalogo={catalogo}
					solicitarAprovacao={solicitarAprovacao}
				/>
			}
		</main>
	);
}
