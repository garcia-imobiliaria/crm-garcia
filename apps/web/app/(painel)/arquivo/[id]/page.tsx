import { notFound } from "next/navigation";

import { archiveDetailResponse } from "@crm/shared";

import FichaArquivo from "@/app/components/FichaArquivo";
import { buscarApi, exigirPerfil } from "@/lib/api-server";

/**
 * Archive event file: the snapshot of a closed or withdrawn property.
 *
 * @param props - Page props.
 * @param props.params - Route parameters; `id` is the record's UUID.
 *
 * @returns The page.
 */
export default async function Arquivo({ params }: { params: Promise<{ id: string }> }) {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	const { id } = await params;
	if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
	const resposta = await buscarApi(`/arquivo/${id}`, archiveDetailResponse);
	if (!resposta) notFound();
	return (
		<main>
			<FichaArquivo registro={resposta.dados} />
		</main>
	);
}
