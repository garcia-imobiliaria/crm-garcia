import { notFound } from "next/navigation";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import FichaContato from "@/app/components/FichaContato";
import { buscarApi, exigirPerfil } from "@/lib/api-server";
import { contactDetailResponse, formOptionsResponse } from "@crm/shared";
export default async function Contato({ params }: { params: Promise<{ id: string }> }) {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	const { id } = await params;
	if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
	const [r, opcoes] = await Promise.all([
		buscarApi(`/contatos/${id}`, contactDetailResponse),
		buscarApi("/opcoes-cadastro", formOptionsResponse),
	]);
	if (!r) notFound();
	return (
		<>
			<CabecalhoPainel />
			<main>
				<FichaContato key={r.dados.atualizado_em} contato={r.dados} opcoes={opcoes?.imoveis} />
			</main>
		</>
	);
}
