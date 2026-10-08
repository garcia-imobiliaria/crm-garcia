import { notFound } from "next/navigation";
import { buscarApi, obterUsuario } from "@/lib/api-server";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import FichaImovel from "@/app/components/FichaImovel";
export default async function PaginaDetalheImovel({ params }) {
	const { id } = await params;
	const usuario = await obterUsuario();
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	const r = await buscarApi("/imoveis/" + id);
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
