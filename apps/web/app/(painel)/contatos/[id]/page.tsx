import { notFound } from "next/navigation";

import { contactDetailResponse, formOptionsResponse } from "@crm/shared";

import FichaContato from "@/app/components/FichaContato";
import { buscarApi, exigirPerfil } from "@/lib/api-server";

import type { ParametrosBusca } from "@/lib/tipos";

/**
 * Contact file page.
 *
 * @param props - Page props.
 * @param props.params - Route parameters; `id` is the record's UUID.
 * @param props.searchParams - Query string; `editar=1` opens the editor.
 *
 * @returns The page.
 */
export default async function Contato({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<ParametrosBusca>;
}) {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	const { id } = await params;
	if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
	const [resposta, opcoes] = await Promise.all([
		buscarApi(`/contatos/${id}`, contactDetailResponse),
		buscarApi("/opcoes-cadastro", formOptionsResponse),
	]);
	if (!resposta) notFound();
	return (
		<main>
			<FichaContato
				key={resposta.dados.atualizado_em}
				iniciarEdicao={(await searchParams).editar === "1"}
				contato={resposta.dados}
				opcoes={opcoes?.imoveis}
			/>
		</main>
	);
}
