import Link from "next/link";
import { notFound } from "next/navigation";

import { propertyDetailResponse } from "@crm/shared";

import GaleriaImovel from "@/app/components/GaleriaImovel";
import { buscarApi, obterUsuario } from "@/lib/api-server";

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
	const resposta = await buscarApi(`/imoveis/${id}`, propertyDetailResponse);
	if (!resposta?.dados) notFound();
	const imovel = resposta.dados;
	const podeEditar =
		["administrador", "gerente", "marketing"].includes(usuario.perfil) ||
		(usuario.perfil === "corretor" && imovel.criado_por === usuario.id);
	return (
		<main className="min-h-screen bg-(--fundo-f9fafb) p-4 sm:p-8">
			<Link href={`/imovel/${id}`}>← Voltar ao imóvel</Link>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">GALERIA</p>
					<h1>Editar mídia</h1>
					<p>{imovel.titulo}</p>
				</div>
			</div>
			<GaleriaImovel
				id={id}
				fotos={imovel.fotos}
				titulo={imovel.titulo ?? ""}
				podeEditar={podeEditar}
			/>
		</main>
	);
}
