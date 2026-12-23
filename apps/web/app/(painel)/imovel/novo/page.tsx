import Link from "next/link";

// app/imovel/novo/page.js
import { archiveDetailResponse, featureCatalogResponse, formOptionsResponse } from "@crm/shared";

import ImovelForm from "@/app/components/ImovelForm";
import VoltarImoveis from "@/app/components/VoltarImoveis";
import { buscarApi, exigirPerfil } from "@/lib/api-server";

import type { ParametrosBusca } from "@/lib/tipos";

/**
 * New property page, optionally prefilled from an archive event.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function PaginaNovoImovel({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	const consulta = await searchParams;
	const origem =
		(
			typeof consulta.origem_arquivo === "string" &&
			/^[a-f0-9-]{36}$/i.test(consulta.origem_arquivo)
		) ?
			consulta.origem_arquivo
		:	null;
	const registro = origem ? await buscarApi(`/arquivo/${origem}`, archiveDetailResponse) : null;
	if (origem && !registro) throw new Error("Registro de origem não encontrado.");
	const iniciais =
		registro ?
			{
				...registro.dados.dados,
				status: "disponivel",
				publicado_site: false,
				publicar_portais: false,
			}
		:	{};
	const [catalogo, opcoes] = await Promise.all([
		buscarApi("/caracteristicas", featureCatalogResponse),
		buscarApi("/opcoes-cadastro", formOptionsResponse),
	]);
	if (!catalogo) throw new Error("Catálogo de características indisponível.");
	return (
		<main className="min-h-screen bg-(--fundo-f9fafb) p-4 sm:p-8">
			{typeof consulta.area === "string" && /^[a-f0-9-]{36}$/i.test(consulta.area) ?
				<Link
					className="crm-secondary crm-back-button"
					href={`/mapeamento/${consulta.area}/editar`}
				>
					← Voltar para ficha da Área
				</Link>
			:	<VoltarImoveis />}
			<h1 className="text-2xl font-bold text-(--texto-1e2939) mt-2 mb-6">Novo imóvel</h1>
			<ImovelForm
				catalogo={catalogo}
				opcoes={opcoes ?? {}}
				arquivoInicial={consulta.tipo === "arquivo" && !origem}
				origemArquivo={origem}
				valoresIniciais={iniciais}
			/>
		</main>
	);
}
