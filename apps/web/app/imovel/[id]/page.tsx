import { notFound } from "next/navigation";
import { buscarApi, obterUsuario } from "@/lib/api-server";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import FichaImovel from "@/app/components/FichaImovel";
import { propertyDetailResponse } from "@crm/shared";

/**
 * Property file page.
 *
 * @param props - Page props.
 * @param props.params - Route parameters; `id` is the record's UUID.
 *
 * @returns The page.
 */
export default async function PaginaDetalheImovel({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const usuario = await obterUsuario();
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	const r = await buscarApi("/imoveis/" + id, propertyDetailResponse);
	if (!r?.dados) notFound();
	return (
		<>
			<CabecalhoPainel />
			<main className="crm-detail-main">
				<FichaImovel imovel={r.dados} usuario={usuario} />
			</main>
		</>
	);
}
