import Link from "next/link";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import RevisarExclusao from "@/app/components/RevisarExclusao";
import type { ParametrosBusca } from "@/lib/tipos";
import { deletionRequestListResponse } from "@crm/shared";

/**
 * Deletion requests, filtered by status.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function Solicitacoes({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const params = await searchParams;
	const status = ["pendente", "aprovada", "negada", "todos"].includes(String(params.status))
		? String(params.status)
		: "pendente";
	const page =
		typeof params.page === "string" &&
		/^\d+$/.test(params.page) &&
		Number(params.page) >= 1 &&
		Number(params.page) <= 1000000
			? Number(params.page)
			: 1;
	const resultado = await buscarApiObrigatoria(
		`/solicitacoes-exclusao?status=${status}&page=${page}`,
		deletionRequestListResponse,
	);
	return (
		<>
			<CabecalhoPainel />
			<main className="p-4 sm:p-8 bg-gray-50 min-h-screen">
				<h1 className="text-2xl font-bold mb-2">Solicitações de exclusão</h1>
				<p className="text-gray-600 mb-5">
					{usuario.perfil === "corretor"
						? "Acompanhe suas solicitações. O imóvel permanece cadastrado enquanto aguarda a decisão."
						: "Revise os pedidos dos corretores. A aprovação exclui definitivamente o imóvel e preserva o registro da decisão."}
				</p>
				<form className="flex gap-3 mb-5">
					<label>
						Status{" "}
						<select name="status" defaultValue={status} className="border rounded p-2 bg-white">
							<option value="pendente">Pendentes</option>
							<option value="aprovada">Aprovadas</option>
							<option value="negada">Negadas</option>
							<option value="todos">Todas</option>
						</select>
					</label>
					<button className="bg-blue-700 text-white px-4 rounded">Filtrar</button>
				</form>
				{!resultado.dados.length && <p>Nenhuma solicitação encontrada.</p>}
				<div className="grid gap-4 lg:grid-cols-2">
					{resultado.dados.map((s) => (
						<article key={s.id} className="bg-white border rounded p-4">
							<h2 className="font-semibold">
								{s.imovel_id ? (
									<Link href={`/imovel/${s.imovel_id}`} className="text-blue-700 underline">
										{s.titulo_imovel}
									</Link>
								) : (
									s.titulo_imovel
								)}
							</h2>
							<p className="text-sm text-gray-600">
								{s.codigo_referencia} · {s.status}
							</p>
							<p className="text-sm mt-2">
								Solicitado por {s.solicitante} em{" "}
								{new Date(s.criado_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
							</p>
							<p className="mt-2 whitespace-pre-wrap break-words">
								{s.motivo || "Sem motivo informado."}
							</p>
							{s.revisor && s.revisado_em && (
								<p className="text-sm mt-2">
									Revisado por {s.revisor} em{" "}
									{new Date(s.revisado_em).toLocaleString("pt-BR", {
										timeZone: "America/Sao_Paulo",
									})}
								</p>
							)}
							{s.status === "pendente" && usuario.perfil !== "corretor" && (
								<RevisarExclusao id={s.id} />
							)}
						</article>
					))}
				</div>
				<nav aria-label="Paginação" className="mt-6 flex gap-5 justify-center">
					{page > 1 && (
						<Link href={`?status=${status}&page=${page - 1}`} className="underline">
							Anterior
						</Link>
					)}
					<span>
						Página {page} de {Math.max(1, resultado.total_paginas)}
					</span>
					{page < resultado.total_paginas && (
						<Link href={`?status=${status}&page=${page + 1}`} className="underline">
							Próxima
						</Link>
					)}
				</nav>
			</main>
		</>
	);
}
