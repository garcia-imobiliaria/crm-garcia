import Link from "next/link";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import ContratosTabela from "@/app/components/ContratosTabela";
import DownloadContratoBase from "@/app/components/DownloadContratoBase";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import type { ParametrosBusca } from "@/lib/tipos";
import { agreementListResponse, type AgreementKind } from "@crm/shared";

const MODALIDADES: Record<AgreementKind, string> = {
	venda: "Venda",
	locacao: "Locação",
	temporada: "Temporada",
};

/**
 * Contracts: the three modalities, and the list of the chosen one with its downloads.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function Contratos({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const q = await searchParams;
	const mod = (Object.keys(MODALIDADES) as AgreementKind[]).find((k) => k === q.modalidade);
	const gestor = ["administrador", "gerente"].includes(usuario.perfil);
	const lista = mod
		? await buscarApiObrigatoria(`/contratos?modalidade=${mod}`, agreementListResponse)
		: null;
	return (
		<>
			<CabecalhoPainel />
			<main>
				{mod && (
					<Link href="/contratos" className="crm-secondary crm-back-button">
						← Voltar às modalidades
					</Link>
				)}
				<div className="crm-page-heading">
					<div>
						<p className="crm-eyebrow">DOCUMENTOS</p>
						<h1>Contratos{mod ? ` · ${MODALIDADES[mod]}` : ""}</h1>
					</div>
					<div className="crm-contract-actions-bar">
						{gestor && (
							<Link
								href={`/contratos/configuracao${mod ? `?modalidade=${mod}` : ""}`}
								className="crm-secondary"
							>
								Configuração padrão
							</Link>
						)}
						{gestor && mod !== "temporada" && (
							<DownloadContratoBase key={mod ?? "todos"} modalidade={mod} />
						)}
						{mod && (
							<>
								<Link
									href={`/contratos/novo?modalidade=${mod}&externo=1`}
									className="crm-secondary"
								>
									+ Contrato externo
								</Link>
								{mod !== "temporada" && (
									<Link href={`/contratos/novo?modalidade=${mod}`} className="crm-primary">
										+ Novo contrato
									</Link>
								)}
							</>
						)}
					</div>
				</div>
				{lista && mod ? (
					<ContratosTabela dados={lista.dados} modalidade={mod} gestor={gestor} />
				) : (
					<div className="crm-management-grid">
						{Object.entries(MODALIDADES).map(([v, n]) => (
							<Link
								className="crm-sheet crm-management-card"
								key={v}
								href={`/contratos?modalidade=${v}`}
							>
								<h2>{n}</h2>
								<span>Acessar →</span>
							</Link>
						))}
					</div>
				)}
			</main>
		</>
	);
}
