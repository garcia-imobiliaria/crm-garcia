import { notFound } from "next/navigation";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import FichaArquivo from "@/app/components/FichaArquivo";
import { buscarApi, exigirPerfil } from "@/lib/api-server";
export default async function Arquivo({ params }) {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	const { id } = await params;
	if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
	const r = await buscarApi(`/arquivo/${id}`);
	if (!r) notFound();
	return (
		<>
			<CabecalhoPainel />
			<main>
				<FichaArquivo registro={r.dados} />
			</main>
		</>
	);
}
