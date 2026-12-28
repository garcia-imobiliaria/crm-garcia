import Link from "next/link";

import { editRequestListResponse, featureCatalogResponse } from "@crm/shared";

import RevisarEdicao from "@/app/components/RevisarEdicao";
import { buscarApi, buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import { mudancasDoPedido, nomesDasCaracteristicas } from "@/lib/campos-imovel";

import type { ParametrosBusca } from "@/lib/tipos";

/**
 * Edit requests with the changed fields, filtered by status.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function SolicitacoesEdicao({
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
		typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1;
	const [resultado, caracteristicas] = await Promise.all([
		buscarApiObrigatoria(
			`/solicitacoes-edicao?status=${status}&page=${page}`,
			editRequestListResponse,
		),
		buscarApi("/caracteristicas", featureCatalogResponse),
	]);
	const catalogo = nomesDasCaracteristicas(caracteristicas?.dados ?? []);
	return (
		<main className="crm-content">
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">COLABORAÇÃO DA EQUIPE</p>
					<h1>Pedidos de alteração</h1>
					<p>Revise cada mudança com clareza. O cadastro só muda após a aprovação.</p>
				</div>
				<span className="crm-pill">{resultado.total} pedido(s)</span>
			</div>
			<nav className="crm-tabs" aria-label="Status dos pedidos">
				{[
					["pendente", "Pendentes"],
					["aprovada", "Aprovados"],
					["negada", "Recusados"],
					["todos", "Todos"],
				].map(([valor, texto]) => (
					<Link
						key={valor}
						href={`?status=${valor}`}
						aria-current={status === valor ? "page" : undefined}
					>
						{texto}
					</Link>
				))}
			</nav>
			{params.enviado === "1" && (
				<p role="status" className="crm-notice">
					Pedido enviado. Suas alterações aguardam a análise da gestão.
				</p>
			)}
			{!resultado.dados.length && (
				<div className="crm-empty">
					<span aria-hidden="true">✓</span>
					<h2>Nenhum pedido por aqui</h2>
					<p>Os pedidos da equipe aparecerão nesta lista para acompanhamento.</p>
					<Link href="/" className="crm-secondary">
						Voltar aos imóveis
					</Link>
				</div>
			)}
			<div className="crm-requests">
				{resultado.dados.map((solicitacao) => (
					<article key={solicitacao.id} className="crm-request">
						<div className="crm-request-heading">
							<div>
								<span className="crm-eyebrow">{solicitacao.solicitante}</span>
								<h2>{solicitacao.titulo_imovel}</h2>
								<p>
									{new Date(solicitacao.criado_em).toLocaleString("pt-BR", {
										timeZone: "America/Sao_Paulo",
									})}
								</p>
							</div>
							<span className="crm-pill">
								{
									{ pendente: "Aguardando análise", aprovada: "Aprovado", negada: "Recusado" }[
										solicitacao.status
									]
								}
							</span>
						</div>
						<div className="crm-change-list">
							{mudancasDoPedido(solicitacao.alteracoes, solicitacao.base, catalogo).map(
								(mudanca) => (
									<div key={mudanca.campo} className="crm-change">
										<strong>{mudanca.rotulo}</strong>
										<div>
											<small>{mudanca.retirar ? "RETIRAR" : "NO MOMENTO DO PEDIDO"}</small>
											<p>
												{mudanca.retirar ? mudanca.retirar.join(", ") || "Nada" : mudanca.antes}
											</p>
										</div>
										<div>
											<small>{mudanca.incluir ? "INCLUIR" : "ALTERAÇÃO PROPOSTA"}</small>
											<p>
												{mudanca.incluir ? mudanca.incluir.join(", ") || "Nada" : mudanca.depois}
											</p>
										</div>
									</div>
								),
							)}
						</div>
						{solicitacao.revisor && solicitacao.revisado_em && (
							<p className="crm-review-by">
								Decisão de {solicitacao.revisor} ·{" "}
								{new Date(solicitacao.revisado_em).toLocaleString("pt-BR", {
									timeZone: "America/Sao_Paulo",
								})}
							</p>
						)}
						{solicitacao.status === "pendente" && usuario.perfil !== "corretor" && (
							<RevisarEdicao id={solicitacao.id} />
						)}
					</article>
				))}
			</div>
			<nav aria-label="Paginação" className="crm-pagination">
				{page > 1 && <Link href={`?status=${status}&page=${page - 1}`}>Anterior</Link>}
				<span>
					Página {page} de {Math.max(1, resultado.total_paginas)}
				</span>
				{page < resultado.total_paginas && (
					<Link href={`?status=${status}&page=${page + 1}`}>Próxima</Link>
				)}
			</nav>
		</main>
	);
}
