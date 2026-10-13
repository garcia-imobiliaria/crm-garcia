// app/imovel/novo/page.js
import Link from "next/link";
import ImovelForm from "@/app/components/ImovelForm";
import { buscarApi, exigirPerfil } from "@/lib/api-server";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import type { ParametrosBusca } from "@/lib/tipos";
import { archiveDetailResponse, featureCatalogResponse, formOptionsResponse } from "@crm/shared";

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
		typeof consulta.origem_arquivo === "string" && /^[a-f0-9-]{36}$/i.test(consulta.origem_arquivo)
			? consulta.origem_arquivo
			: null;
	const registro = origem ? await buscarApi(`/arquivo/${origem}`, archiveDetailResponse) : null;
	if (origem && !registro) throw Error("Registro de origem não encontrado.");
	const iniciais = registro
		? {
				...registro.dados.dados,
				status: "disponivel",
				publicado_site: false,
				publicar_portais: false,
			}
		: {};
	const [catalogo, opcoes] = await Promise.all([
		buscarApi("/caracteristicas", featureCatalogResponse),
		buscarApi("/opcoes-cadastro", formOptionsResponse),
	]);
	if (!catalogo) throw new Error("Catálogo de características indisponível.");
	return (
		<>
			<CabecalhoPainel />
			<main className="min-h-screen bg-gray-50 p-4 sm:p-8">
				<Link href="/" className="text-blue-600 underline text-sm">
					← Voltar para a listagem
				</Link>
				<h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">Novo imóvel</h1>
				<ImovelForm
					catalogo={catalogo}
					opcoes={opcoes ?? {}}
					arquivoInicial={consulta.tipo === "arquivo" && !origem}
					origemArquivo={origem}
					valoresIniciais={iniciais}
				/>
			</main>
		</>
	);
}
