// app/imovel/[id]/editar/page.js
import Link from "next/link";
import VistoriaEditor from "@/app/components/VistoriaEditor";
import ImovelForm from "@/app/components/ImovelForm";
import { buscarApi, exigirPerfil } from "@/lib/api-server";
import { notFound, redirect } from "next/navigation";
import {
	agreementDetailResponse,
	featureCatalogResponse,
	formOptionsResponse,
	propertyDetailResponse,
} from "@crm/shared";

async function buscarImovel(id: string) {
	const dados = await buscarApi(`/imoveis/${id}`, propertyDetailResponse);
	return dados?.dados ?? null;
}

/**
 * Property edit page; brokers editing someone else's property send an edit request.
 *
 * @param props - Page props.
 * @param props.params - Route parameters; `id` is the record's UUID.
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
	const query = await searchParams;
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	if (query.vistoria === "1" && query.contrato) {
		if (!/^[0-9a-f-]{36}$/i.test(query.contrato)) notFound();
		const contrato = await buscarApi(`/contratos/${query.contrato}`, agreementDetailResponse);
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
			<main className="min-h-screen bg-gray-50 p-8">
				<p className="text-gray-600">Imóvel não encontrado.</p>
			</main>
		);
	}

	if (query.vistoria === "1") {
		const retorno =
			query.contrato && /^[0-9a-f-]{36}$/i.test(query.contrato)
				? `/contratos?modalidade=${query.modalidade === "temporada" ? "temporada" : "locacao"}&contrato=${query.contrato}`
				: `/imovel/${id}`;
		return (
			<main className="min-h-screen bg-gray-50 p-4 sm:p-8">
				<Link href={retorno} className="crm-back-link">
					← Voltar
				</Link>
				<h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">
					Características para vistoria
				</h1>
				<VistoriaEditor imovel={imovel} catalogo={catalogo} retorno={retorno} />
			</main>
		);
	}

	return (
		<main className="min-h-screen bg-gray-50 p-4 sm:p-8">
			<Link href={`/imovel/${id}`} className="text-blue-600 underline text-sm">
				← Voltar para o imóvel
			</Link>
			<h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">Editar imóvel</h1>
			<ImovelForm
				opcoes={opcoes ?? {}}
				imovelId={id}
				valoresIniciais={imovel}
				catalogo={catalogo}
				solicitarAprovacao={usuario.perfil === "corretor" && imovel.criado_por !== usuario.id}
			/>
		</main>
	);
}
