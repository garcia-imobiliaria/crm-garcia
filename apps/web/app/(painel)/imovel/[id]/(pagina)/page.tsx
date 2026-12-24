import { notFound } from "next/navigation";

import { propertyDetailResponse } from "@crm/shared";

import FichaImovel from "@/app/components/FichaImovel";
import { buscarApi, obterUsuario } from "@/lib/api-server";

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
	const resposta = await buscarApi(`/imoveis/${id}`, propertyDetailResponse);
	if (!resposta?.dados) notFound();
	return (
		<main className="crm-detail-main">
			<FichaImovel imovel={resposta.dados} usuario={usuario} />
		</main>
	);
}
