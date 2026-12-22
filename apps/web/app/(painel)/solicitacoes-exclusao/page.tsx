import Link from "next/link";

import { deletionRequestListResponse } from "@crm/shared";

import RevisarExclusao from "@/app/components/RevisarExclusao";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import type { ParametrosBusca } from "@/lib/tipos";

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
	const status =
		["pendente", "aprovada", "negada", "todos"].includes(String(params.status)) ?
			String(params.status)
		:	"pendente";
	const page =
		(
			typeof params.page === "string" &&
			/^\d+$/.test(params.page) &&
			Number(params.page) >= 1 &&
			Number(params.page) <= 1000000
		) ?
			Number(params.page)
		:	1;
	const resultado = await buscarApiObrigatoria(
		`/solicitacoes-exclusao?status=${status}&page=${page}`,
		deletionRequestListResponse,
	);
	return (
		<main className="p-4 sm:p-8 bg-(--fundo-f9fafb) min-h-screen">
			<h1 className="text-2xl font-bold mb-2">Solicitações de exclusão</h1>
			<p className="text-(--texto-4a5565) mb-5">
				{usuario.perfil === "corretor" ?
					"Acompanhe suas solicitações. O imóvel permanece cadastrado enquanto aguarda a decisão."
				:	"Revise os pedidos dos corretores. A aprovação exclui definitivamente o imóvel e preserva o registro da decisão."
				}
			</p>
			<form className="flex gap-3 mb-5">
				<label>
					Status{" "}
					<select
						name="status"
						defaultValue={status}
						className="border rounded p-2 bg-(--fundo-ffffff)"
					>
						<option value="pendente">Pendentes</option>
						<option value="aprovada">Aprovadas</option>
						<option value="negada">Negadas</option>
						<option value="todos">Todas</option>
					</select>
				</label>
				<button className="bg-(--fundo-1447e6) text-(--texto-ffffff) px-4 rounded">Filtrar</button>
			</form>
			{!resultado.dados.length && <p>Nenhuma solicitação encontrada.</p>}
			<div className="grid gap-4 lg:grid-cols-2">
				{resultado.dados.map((solicitacao) => (
					<article key={solicitacao.id} className="bg-(--fundo-ffffff) border rounded p-4">
						<h2 className="font-semibold">
							{solicitacao.imovel_id ?
								<Link
									href={`/imovel/${solicitacao.imovel_id}`}
									className="text-(--texto-1447e6) underline"
								>
									{solicitacao.titulo_imovel}
								</Link>
							:	solicitacao.titulo_imovel}
						</h2>
						<p className="text-sm text-(--texto-4a5565)">
							{solicitacao.codigo_referencia} · {solicitacao.status}
						</p>
						<p className="text-sm mt-2">
							Solicitado por {solicitacao.solicitante} em{" "}
							{new Date(solicitacao.criado_em).toLocaleString("pt-BR", {
								timeZone: "America/Sao_Paulo",
							})}
						</p>
						<p className="mt-2 whitespace-pre-wrap break-words">
							{solicitacao.motivo || "Sem motivo informado."}
						</p>
						{solicitacao.revisor && solicitacao.revisado_em && (
							<p className="text-sm mt-2">
								Revisado por {solicitacao.revisor} em{" "}
								{new Date(solicitacao.revisado_em).toLocaleString("pt-BR", {
									timeZone: "America/Sao_Paulo",
								})}
							</p>
						)}
						{solicitacao.status === "pendente" && usuario.perfil !== "corretor" && (
							<RevisarExclusao id={solicitacao.id} />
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
	);
}
