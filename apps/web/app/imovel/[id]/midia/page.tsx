import Link from "next/link";
import { notFound } from "next/navigation";
import { buscarApi, obterUsuario } from "@/lib/api-server";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import GaleriaImovel from "@/app/components/GaleriaImovel";
import { propertyDetailResponse } from "@crm/shared";

/**
 * Photo management page of a property.
 *
 * @param props - Page props.
 * @param props.params - Route parameters; `id` is the record's UUID.
 *
 * @returns The page.
 */
export default async function Midia({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const usuario = await obterUsuario();
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	const r = await buscarApi(`/imoveis/${id}`, propertyDetailResponse);
	if (!r?.dados) notFound();
	const i = r.dados;
	const podeEditar =
		["administrador", "gerente", "marketing"].includes(usuario.perfil) ||
		(usuario.perfil === "corretor" && i.criado_por === usuario.id);
	return (
		<>
			<CabecalhoPainel />
			<main className="min-h-screen bg-gray-50 p-4 sm:p-8">
				<Link href={`/imovel/${id}`}>← Voltar ao imóvel</Link>
				<div className="crm-page-heading">
					<div>
						<p className="crm-eyebrow">GALERIA</p>
						<h1>Editar mídia</h1>
						<p>{i.titulo}</p>
					</div>
				</div>
				<GaleriaImovel id={id} fotos={i.fotos} titulo={i.titulo ?? ""} podeEditar={podeEditar} />
			</main>
		</>
	);
}
