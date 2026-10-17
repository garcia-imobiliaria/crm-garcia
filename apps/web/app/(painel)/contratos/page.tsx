import Link from "next/link";

import { agreementListResponse } from "@crm/shared";

import ContratosTabela from "@/app/components/ContratosTabela";
import DownloadContratoBase from "@/app/components/DownloadContratoBase";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import type { AgreementKind } from "@crm/shared";

import type { ParametrosBusca } from "@/lib/tipos";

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
	const parametros = await searchParams;
	const modalidade = (Object.keys(MODALIDADES) as AgreementKind[]).find(
		(chave) => chave === parametros.modalidade,
	);
	const gestor = ["administrador", "gerente"].includes(usuario.perfil);
	const lista =
		modalidade ?
			await buscarApiObrigatoria(`/contratos?modalidade=${modalidade}`, agreementListResponse)
		:	null;
	return (
		<main>
			{modalidade && (
				<Link href="/contratos" className="crm-secondary crm-back-button">
					← Voltar às modalidades
				</Link>
			)}
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">DOCUMENTOS</p>
					<h1>Contratos{modalidade ? ` · ${MODALIDADES[modalidade]}` : ""}</h1>
				</div>
				<div className="crm-contract-actions-bar">
					{gestor && (
						<Link
							href={`/contratos/configuracao${modalidade ? `?modalidade=${modalidade}` : ""}`}
							className="crm-secondary"
						>
							Configuração padrão
						</Link>
					)}
					{gestor && modalidade !== "temporada" && (
						<DownloadContratoBase key={modalidade ?? "todos"} modalidade={modalidade} />
					)}
					{modalidade && (
						<>
							<Link
								href={`/contratos/novo?modalidade=${modalidade}&externo=1`}
								className="crm-secondary"
							>
								+ Contrato externo
							</Link>
							{modalidade !== "temporada" && (
								<Link href={`/contratos/novo?modalidade=${modalidade}`} className="crm-primary">
									+ Novo contrato
								</Link>
							)}
						</>
					)}
				</div>
			</div>
			{lista && modalidade ?
				<ContratosTabela dados={lista.dados} modalidade={modalidade} gestor={gestor} />
			:	<div className="crm-management-grid">
					{Object.entries(MODALIDADES).map(([valor, rotulo]) => (
						<Link
							className="crm-sheet crm-management-card"
							key={valor}
							href={`/contratos?modalidade=${valor}`}
						>
							<h2>{rotulo}</h2>
							<span>Acessar →</span>
						</Link>
					))}
				</div>
			}
		</main>
	);
}
