import Link from "next/link";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import RevisarEdicao from "@/app/components/RevisarEdicao";
import type { ParametrosBusca } from "@/lib/tipos";
import { editRequestListResponse } from "@crm/shared";
const nomes: Record<string, string> = {
	titulo: "Título",
	descricao: "Descrição",
	valor_venda: "Valor de venda",
	valor_aluguel: "Aluguel",
	valor_temporada: "Diária",
	tipo_imovel: "Tipo de imóvel",
	finalidade: "Finalidade",
	status: "Situação",
	caracteristicas: "Características",
	em_condominio: "Em condomínio",
	nome_condominio: "Condomínio",
	area_util: "Área útil",
	area_total: "Área total",
	vagas_garagem: "Vagas",
	aceita_pet: "Aceita pet",
	ano_construcao: "Ano de construção",
};
const formatar = (valor: unknown, campo: string) =>
	valor === null || valor === undefined
		? "Não informado"
		: typeof valor === "boolean"
			? valor
				? "Sim"
				: "Não"
			: Array.isArray(valor)
				? valor.join(", ") || "Nenhuma"
				: campo.startsWith("valor_")
					? Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
					: String(valor);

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
	const status = ["pendente", "aprovada", "negada", "todos"].includes(String(params.status))
		? String(params.status)
		: "pendente";
	const page =
		typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1;
	const resultado = await buscarApiObrigatoria(
		`/solicitacoes-edicao?status=${status}&page=${page}`,
		editRequestListResponse,
	);
	return (
		<>
			<CabecalhoPainel />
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
					{resultado.dados.map((s) => (
						<article key={s.id} className="crm-request">
							<div className="crm-request-heading">
								<div>
									<span className="crm-eyebrow">{s.solicitante}</span>
									<h2>{s.titulo_imovel}</h2>
									<p>
										{new Date(s.criado_em).toLocaleString("pt-BR", {
											timeZone: "America/Sao_Paulo",
										})}
									</p>
								</div>
								<span className="crm-pill">
									{
										{ pendente: "Aguardando análise", aprovada: "Aprovado", negada: "Recusado" }[
											s.status
										]
									}
								</span>
							</div>
							<div className="crm-change-list">
								{Object.entries(s.alteracoes).map(([campo, valor]) => (
									<div key={campo} className="crm-change">
										<strong>{nomes[campo] || campo.replaceAll("_", " ")}</strong>
										<div>
											<small>NO MOMENTO DO PEDIDO</small>
											<p>{formatar(s.base[campo], campo)}</p>
										</div>
										<div>
											<small>ALTERAÇÃO PROPOSTA</small>
											<p>{formatar(valor, campo)}</p>
										</div>
									</div>
								))}
							</div>
							{s.revisor && s.revisado_em && (
								<p className="crm-review-by">
									Decisão de {s.revisor} ·{" "}
									{new Date(s.revisado_em).toLocaleString("pt-BR", {
										timeZone: "America/Sao_Paulo",
									})}
								</p>
							)}
							{s.status === "pendente" && usuario.perfil !== "corretor" && (
								<RevisarEdicao id={s.id} />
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
		</>
	);
}
