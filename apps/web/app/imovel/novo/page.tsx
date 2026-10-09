// app/imovel/novo/page.js
import Link from "next/link";
import ImovelForm from "@/app/components/ImovelForm";
import { buscarApi, exigirPerfil } from "@/lib/api-server";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import type { CatalogoCaracteristicas } from "@/app/components/tipos";
import type { OpcoesCadastro, ParametrosBusca, RespostaDados } from "@/lib/tipos";

export default async function PaginaNovoImovel({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	const consulta = await searchParams;
	const origem =
		typeof consulta.origem_arquivo === "string" && /^[a-f0-9-]{36}$/i.test(consulta.origem_arquivo)
			? consulta.origem_arquivo
			: null;
	const registro = origem
		? await buscarApi<RespostaDados<{ dados: Record<string, unknown> }>>(`/arquivo/${origem}`)
		: null;
	if (origem && !registro) throw Error("Registro de origem não encontrado.");
	const iniciais = registro
		? {
				...registro.dados.dados,
				status: "disponivel",
				publicado_site: false,
				publicar_portais: false,
			}
		: {};
	const [catalogo, opcoes] = await Promise.all([
		buscarApi<CatalogoCaracteristicas>("/caracteristicas"),
		buscarApi<OpcoesCadastro>("/opcoes-cadastro"),
	]);
	if (!catalogo) throw new Error("Catálogo de características indisponível.");
	return (
		<>
			<CabecalhoPainel />
			<main className="min-h-screen bg-gray-50 p-4 sm:p-8">
				<Link href="/" className="text-blue-600 underline text-sm">
					← Voltar para a listagem
				</Link>
				<h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">Novo imóvel</h1>
				<ImovelForm
					catalogo={catalogo}
					opcoes={opcoes || {}}
					arquivoInicial={consulta.tipo === "arquivo" && !origem}
					origemArquivo={origem}
					valoresIniciais={iniciais}
				/>
			</main>
		</>
	);
}
