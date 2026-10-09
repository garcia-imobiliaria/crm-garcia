// app/imovel/[id]/editar/page.js
import Link from "next/link";
import ImovelForm from "@/app/components/ImovelForm";
import { buscarApi, exigirPerfil } from "@/lib/api-server";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import { notFound } from "next/navigation";
import type { CatalogoCaracteristicas } from "@/app/components/tipos";
import type { Imovel, OpcoesCadastro, RespostaDados } from "@/lib/tipos";

async function buscarImovel(id: string) {
	const dados = await buscarApi<RespostaDados<Imovel>>(`/imoveis/${id}`);
	return dados?.dados || null;
}

export default async function PaginaEditarImovel({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	const [imovel, catalogo, opcoes] = await Promise.all([
		buscarImovel(id),
		buscarApi<CatalogoCaracteristicas>("/caracteristicas"),
		buscarApi<OpcoesCadastro>("/opcoes-cadastro"),
	]);
	if (!catalogo) throw new Error("Catálogo de características indisponível.");

	if (!imovel) {
		return (
			<main className="min-h-screen bg-gray-50 p-8">
				<p className="text-gray-600">Imóvel não encontrado.</p>
			</main>
		);
	}

	return (
		<>
			<CabecalhoPainel />
			<main className="min-h-screen bg-gray-50 p-4 sm:p-8">
				<Link href={`/imovel/${id}`} className="text-blue-600 underline text-sm">
					← Voltar para o imóvel
				</Link>
				<h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">Editar imóvel</h1>
				<ImovelForm
					opcoes={opcoes || {}}
					imovelId={id}
					valoresIniciais={imovel}
					catalogo={catalogo}
					solicitarAprovacao={usuario.perfil === "corretor" && imovel.criado_por !== usuario.id}
				/>
			</main>
		</>
	);
}
