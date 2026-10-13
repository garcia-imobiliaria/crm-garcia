import { buscarApiObrigatoria, obterUsuario } from "@/lib/api-server";
import CabecalhoPainel from "./components/CabecalhoPainel";
import CatalogoImoveis from "./components/CatalogoImoveis";
import { parametrosFiltros } from "@/lib/filtros-imoveis";
import type { ParametrosBusca } from "@/lib/tipos";
import { featureCatalogResponse, propertyListResponse } from "@crm/shared";

/**
 * Property catalog, the panel's home page.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function PaginaInicial({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	const filtros = parametrosFiltros(await searchParams);
	filtros.delete("page");
	if (!filtros.has("status")) filtros.set("status", "disponivel");
	const usuario = await obterUsuario();
	const [resultado, catalogo] = await Promise.all([
		buscarApiObrigatoria(`/imoveis?${filtros}`, propertyListResponse, {
			aceitarFiltrosInvalidos: true,
		}),
		buscarApiObrigatoria("/caracteristicas", featureCatalogResponse),
	]);
	return (
		<>
			<CabecalhoPainel />
			<main className="crm-catalog-main">
				<CatalogoImoveis
					key={filtros.toString()}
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
