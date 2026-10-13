import { buscarApi, obterUsuario } from "@/lib/api-server";
import AvisoPainel from "./components/AvisoPainel";
import CabecalhoPainel from "./components/CabecalhoPainel";
import CatalogoImoveis from "./components/CatalogoImoveis";
import { textoAviso } from "@/lib/avisos";
import { parametrosFiltros } from "@/lib/filtros-imoveis";
import type { ParametrosBusca } from "@/lib/tipos";
import { featureCatalogResponse, propertyListResponse } from "@crm/shared";

/**
 * Listagem de imóveis, página inicial do painel. Mostra o aviso deixado por um
 * redirecionamento (`?aviso=sem-permissao`).
 *
 * @param props - Propriedades da página.
 * @param props.searchParams - Filtros da listagem e o código do aviso, vindos da URL.
 *
 * @returns A página.
 */
export default async function PaginaInicial({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	const parametros = await searchParams;
	const filtros = parametrosFiltros(parametros);
	filtros.delete("page");
	if (!filtros.has("status")) filtros.set("status", "disponivel");
	const usuario = await obterUsuario();
	const [resultado, catalogo] = await Promise.all([
		buscarApi(`/imoveis?${filtros}`, propertyListResponse, { aceitarFiltrosInvalidos: true }),
		buscarApi("/caracteristicas", featureCatalogResponse),
	]);
	if (!resultado || !catalogo) throw new Error("Não foi possível carregar os imóveis.");
	return (
		<>
			<CabecalhoPainel />
			<main className="crm-catalog-main">
				<AvisoPainel texto={textoAviso(parametros.aviso)} />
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
