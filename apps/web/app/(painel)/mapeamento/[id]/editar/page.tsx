import { notFound } from "next/navigation";

import FormularioArea from "@/app/components/FormularioArea";
import { exigirPerfil } from "@/lib/api-server";

/** Edição da ficha de uma área mapeada. */
export default async function EditarArea({ params }: { params: Promise<{ id: string }> }) {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	const { id } = await params;
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	return (
		<main className="crm-mapping-page">
			<a href={`/mapeamento?area=${id}`}>← Voltar ao mapeamento</a>
			<h1>Editar ficha da área</h1>
			<FormularioArea id={id} />
		</main>
	);
}
