import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";

import { propertyDetailResponse } from "@crm/shared";

import EsqueletoGaleria from "@/app/components/EsqueletoGaleria";
import GaleriaImovel from "@/app/components/GaleriaImovel";
import { buscarApi, obterUsuario } from "@/lib/api-server";

import type { SessionUser } from "@crm/shared";

/** Reads the property once per request: the title and the gallery wait for it separately. */
const carregarImovel = cache(async (id: string) => {
	const resposta = await buscarApi(`/imoveis/${id}`, propertyDetailResponse);
	if (!resposta?.dados) notFound();
	return resposta.dados;
});

/**
 * Line under the heading with the title of the property.
 *
 * @param props - Component props.
 * @param props.id - Property ID.
 *
 * @returns The rendered element.
 */
async function TituloDoImovel({ id }: { id: string }) {
	const { titulo } = await carregarImovel(id);
	return <p>{titulo}</p>;
}

/**
 * Photo manager of the property, with what the user may do.
 *
 * @param props - Component props.
 * @param props.id - Property ID.
 * @param props.usuario - Signed-in user.
 *
 * @returns The rendered element.
 */
async function GaleriaDoImovel({ id, usuario }: { id: string; usuario: SessionUser }) {
	const imovel = await carregarImovel(id);
	const podeEditar =
		["administrador", "gerente", "marketing"].includes(usuario.perfil) ||
		(usuario.perfil === "corretor" && imovel.criado_por === usuario.id);
	return (
		<GaleriaImovel
			id={id}
			fotos={imovel.fotos}
			titulo={imovel.titulo ?? ""}
			podeEditar={podeEditar}
		/>
	);
}

/**
 * Photo management page of a property. The heading shows at once; the title of the property and the
 * gallery wait for the API behind an outline.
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
	return (
		<main className="min-h-screen bg-(--fundo-f9fafb) p-4 sm:p-8">
			<Link href={`/imovel/${id}`}>← Voltar ao imóvel</Link>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">GALERIA</p>
					<h1>Editar mídia</h1>
					<Suspense
						fallback={
							<p className="flow-root" aria-hidden="true">
								<span className="crm-esqueleto crm-esqueleto-texto w-64" />
							</p>
						}
					>
						<TituloDoImovel id={id} />
					</Suspense>
				</div>
			</div>
			<Suspense fallback={<EsqueletoGaleria />}>
				<GaleriaDoImovel id={id} usuario={usuario} />
			</Suspense>
		</main>
	);
}
