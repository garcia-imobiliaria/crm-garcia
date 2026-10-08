import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import CatalogoImoveis from "@/app/components/CatalogoImoveis";
import { buscarApi, exigirPerfil } from "@/lib/api-server";
import { parametrosFiltros } from "@/lib/filtros-imoveis";
export default async function Arquivo({ searchParams }) {
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const busca = await searchParams,
		filtros = parametrosFiltros(busca);
	filtros.delete("page");
	for (const c of ["periodo", "data_inicio", "data_fim"])
		if (typeof busca[c] === "string") filtros.set(c, busca[c]);
	if (!filtros.has("status")) filtros.set("status", "todos");
	if (!filtros.has("periodo")) filtros.set("periodo", "5anos");
	const [resultado, catalogo] = await Promise.all([
		buscarApi(`/arquivo?${filtros}`, { aceitarFiltrosInvalidos: true }),
		buscarApi("/caracteristicas"),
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
