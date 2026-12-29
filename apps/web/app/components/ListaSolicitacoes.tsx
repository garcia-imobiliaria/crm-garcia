import Link from "next/link";

import { AvisoDecisao } from "./AvisoDecisao";
import { DecisoesVistas, MarcaNova } from "./DecisoesVistas";
import RevisarSolicitacao from "./RevisarSolicitacao";

import type { ReactNode } from "react";

import type { DeletionRequestRecord, EditRequestRecord, Perfil, RequestStatus } from "@crm/shared";

import type { ParametrosBusca } from "@/lib/tipos";

/** Tabs of both lists, in order. */
const ABAS = [
	["pendente", "Pendentes"],
	["aprovada", "Aprovadas"],
	["negada", "Recusadas"],
	["todos", "Todas"],
] as const;

/** Tab of a list of requests. */
type Aba = (typeof ABAS)[number][0];

const SITUACOES: Record<RequestStatus, string> = {
	pendente: "Aguardando análise",
	aprovada: "Aprovada",
	negada: "Recusada",
};

/**
 * Tab and page asked in the address. Without a tab, management opens what waits for a decision and
 * a broker opens everything, the newest first.
 *
 * @param parametros - Query string of the page.
 * @param perfil - Role of the user.
 *
 * @returns The tab and the page.
 */
export function recorteDaLista(
	parametros: ParametrosBusca,
	perfil: Perfil,
): { status: Aba; page: number } {
	const aba = ABAS.find(([valor]) => valor === parametros.status)?.[0];
	return {
		status: aba ?? (perfil === "corretor" ? "todos" : "pendente"),
		page:
			typeof parametros.page === "string" && /^[1-9]\d{0,5}$/.test(parametros.page) ?
				Number(parametros.page)
			:	1,
	};
}

/**
 * Date and time of a request, in the agency's time zone.
 *
 * @param data - ISO date.
 *
 * @returns The date in Portuguese.
 */
const dataHora = (data: string) =>
	new Date(data).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

/**
 * List of edit or deletion requests: tabs, one card per request with its decision, and pages. Both
 * kinds look and read the same; only the body of the card changes.
 *
 * @param props - Component props.
 * @param props.tipo - Kind of request.
 * @param props.perfil - Role of the user; management gets the decision buttons.
 * @param props.recorte - Tab and page shown.
 * @param props.recorte.status - Tab.
 * @param props.recorte.page - Page.
 * @param props.resultado - Requests of the page, with the totals.
 * @param props.resultado.dados - Requests of the page.
 * @param props.resultado.total - Requests in the tab.
 * @param props.resultado.total_paginas - Pages in the tab.
 * @param props.aviso - Message above the list.
 * @param props.corpo - What the request asks for.
 *
 * @returns The rendered element.
 */
export function ListaSolicitacoes<T extends EditRequestRecord | DeletionRequestRecord>({
	tipo,
	perfil,
	recorte: { status, page },
	resultado,
	aviso,
	corpo,
}: {
	tipo: "edicao" | "exclusao";
	perfil: Perfil;
	recorte: { status: Aba; page: number };
	resultado: { dados: T[]; total: number; total_paginas: number };
	aviso?: ReactNode;
	corpo: (solicitacao: T) => ReactNode;
}) {
	const corretor = perfil === "corretor";
	const nova = (solicitacao: T) =>
		corretor && solicitacao.status !== "pendente" && !solicitacao.visto_em;
	return (
		<main className="crm-content">
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">COLABORAÇÃO DA EQUIPE</p>
					<h1>{tipo === "edicao" ? "Solicitações de alteração" : "Solicitações de exclusão"}</h1>
					<p>
						{tipo === "edicao" ?
							"O cadastro só muda depois da aprovação da gestão."
						:	"O imóvel continua cadastrado até a decisão. A aprovação o exclui de vez e guarda o registro."
						}
					</p>
				</div>
				<span className="crm-pill">
					{resultado.total} {resultado.total === 1 ? "solicitação" : "solicitações"}
				</span>
			</div>
			<nav className="crm-tabs" aria-label="Situação das solicitações">
				{ABAS.map(([valor, texto]) => (
					<Link
						key={valor}
						href={`?status=${valor}`}
						aria-current={status === valor ? "page" : undefined}
					>
						{texto}
					</Link>
				))}
			</nav>
			{aviso}
			{corretor && (
				<DecisoesVistas
					tipo={tipo}
					ids={resultado.dados.filter(nova).map((solicitacao) => solicitacao.id)}
				/>
			)}
			<AvisoDecisao>
				{!resultado.dados.length && (
					<div className="crm-empty">
						<span aria-hidden="true">✓</span>
						<h2>Nenhuma solicitação por aqui</h2>
						<p>
							{corretor ?
								"As suas solicitações aparecem nesta lista, com a decisão da gestão."
							:	"As solicitações da equipe aparecem nesta lista."}
						</p>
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
									<h2>
										{solicitacao.imovel_id ?
											<Link
												className="text-(--texto-1447e6) underline"
												href={`/imovel/${solicitacao.imovel_id}`}
											>
												{solicitacao.titulo_imovel}
											</Link>
										:	solicitacao.titulo_imovel}
									</h2>
									<p>{dataHora(solicitacao.criado_em)}</p>
								</div>
								<div className="crm-request-status">
									<MarcaNova nova={nova(solicitacao)} />
									<span className="crm-pill">{SITUACOES[solicitacao.status]}</span>
								</div>
							</div>
							{corpo(solicitacao)}
							{solicitacao.status === "negada" && (
								<div className="crm-request-reason">
									<strong>Motivo da recusa</strong>
									<p>{solicitacao.motivo_recusa ?? "Motivo não registrado"}</p>
								</div>
							)}
							{solicitacao.revisor && solicitacao.revisado_em && (
								<p className="crm-review-by">
									Decisão de {solicitacao.revisor} · {dataHora(solicitacao.revisado_em)}
								</p>
							)}
							{solicitacao.status === "pendente" && !corretor && (
								<RevisarSolicitacao
									tipo={tipo}
									id={solicitacao.id}
									titulo={solicitacao.titulo_imovel}
								/>
							)}
						</article>
					))}
				</div>
			</AvisoDecisao>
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
