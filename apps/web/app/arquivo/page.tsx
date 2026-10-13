import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import CatalogoImoveis from "@/app/components/CatalogoImoveis";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import { parametrosFiltros } from "@/lib/filtros-imoveis";
import type { ParametrosBusca } from "@/lib/tipos";
import { archiveListResponse, featureCatalogResponse } from "@crm/shared";

/**
 * Archive catalog: closed and withdrawn properties, filtered by period and the catalog filters.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function Arquivo({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const busca = await searchParams,
		filtros = parametrosFiltros(busca);
	filtros.delete("page");
	for (const c of ["periodo", "data_inicio", "data_fim"])
		if (typeof busca[c] === "string") filtros.set(c, busca[c]);
	if (!filtros.has("status")) filtros.set("status", "todos");
	if (!filtros.has("periodo")) filtros.set("periodo", "5anos");
	const [resultado, catalogo] = await Promise.all([
		buscarApiObrigatoria(`/arquivo?${filtros}`, archiveListResponse, {
			aceitarFiltrosInvalidos: true,
		}),
		buscarApiObrigatoria("/caracteristicas", featureCatalogResponse),
	]);
	return (
		<>
			<CabecalhoPainel />
			<main className="crm-catalog-main">
				<CatalogoImoveis
					arquivo
					inicial={resultado}
					filtrosIniciais={filtros.toString()}
					catalogo={catalogo}
					usuario={usuario}
					mapsKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || ""}
				/>
			</main>
		</>
	);
}
