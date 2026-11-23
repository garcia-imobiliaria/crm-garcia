import PreviaKml from "@/app/components/PreviaKml";
import { exigirPerfil } from "@/lib/api-server";

/** Mapeamento de áreas sobre o acervo. */
export default async function Mapeamento({
	searchParams,
}: {
	searchParams: Promise<{ config?: string }>;
}) {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	return (
		<main className="crm-mapping-page">
			<h1>Mapeamento</h1>
			<PreviaKml config={(await searchParams).config === "dados"} />
		</main>
	);
}
