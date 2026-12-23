import Link from "next/link";

import {
	agreementDetailResponse,
	agreementListResponse,
	contactDetailResponse,
	contactSpouseResponse,
	featureCatalogResponse,
	propertyDetailResponse,
} from "@crm/shared";

import ContratosPainel from "@/app/components/ContratosPainel";
import DownloadContratoBase from "@/app/components/DownloadContratoBase";
import VistoriaEditor from "@/app/components/VistoriaEditor";
import { buscarApi, buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import type { AgreementKind } from "@crm/shared";

import type { ParametrosBusca } from "@/lib/tipos";

const MODALIDADES: Record<AgreementKind, string> = {
	venda: "Venda",
	locacao: "Locação",
	temporada: "Temporada",
};

/**
 * Contracts: the three modalities, and the panel of the chosen one with the selected contract,
 * its documents and downloads; with `vistoria=1`, the inspection rooms of its property.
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
	const selecionado =
		(
			typeof parametros.contrato === "string" &&
			lista?.dados.some((contrato) => contrato.id === parametros.contrato)
		) ?
			parametros.contrato
		:	null;
	const inicial =
		selecionado ? await buscarApi(`/contratos/${selecionado}`, agreementDetailResponse) : null;
	const propriedade =
		inicial ? await buscarApi(`/imoveis/${inicial.dados.imovel_id}`, propertyDetailResponse) : null;
	if (parametros.vistoria === "1") {
		const retorno =
			modalidade ?
				`/contratos?modalidade=${modalidade}${selecionado ? `&contrato=${selecionado}` : ""}`
			:	"/contratos";
		const catalogo =
			inicial && propriedade && modalidade !== "venda" ?
				await buscarApiObrigatoria("/caracteristicas", featureCatalogResponse)
			:	null;
		return (
			<main className="min-h-screen bg-(--fundo-f9fafb) p-4 sm:p-8">
				<Link href={retorno} className="crm-back-link">
					← Voltar ao contrato
				</Link>
				<h1 className="text-2xl font-bold text-(--texto-1e2939) mt-2 mb-6">
					Características para vistoria
				</h1>
				{catalogo && propriedade ?
					<VistoriaEditor
						key={propriedade.dados.id}
						imovel={propriedade.dados}
						catalogo={catalogo}
						retorno={retorno}
					/>
				:	<p role="alert">
						Não foi possível encontrar o imóvel deste contrato para editar a vistoria.
					</p>
				}
			</main>
		);
	}
	// Contrato externo: cônjuges dos participantes, como o cadastro os vincula.
	const conjuges: Record<string, string> = {},
		pares: Record<string, string> = {};
	if (inicial?.dados.dados.externo)
		await Promise.all(
			[...inicial.dados.dados.locadores, ...inicial.dados.dados.locatarios].map(async (parte) => {
				if (!parte.contato_id) return;
				const vinculo = await buscarApi(
					`/contatos/${parte.contato_id}/conjuges`,
					contactSpouseResponse,
				);
				if (vinculo?.dados.conjuge_id) {
					pares[parte.contato_id] = vinculo.dados.conjuge_id;
					const pessoa = await buscarApi(
						`/contatos/${vinculo.dados.conjuge_id}`,
						contactDetailResponse,
					);
					if (pessoa) conjuges[parte.contato_id] = pessoa.dados.nome;
				} else if (vinculo?.dados.sem_acesso) conjuges[parte.contato_id] = "Acesso restrito";
			}),
		);
	return (
		<main>
			{parametros.vistoriaPendente === "1" && (
				<p role="status">
					Características enviadas para aprovação. O contrato continua selecionado.
				</p>
			)}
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
				<ContratosPainel
					key={`${modalidade}:${selecionado ?? ""}`}
					dados={lista.dados}
					modalidade={modalidade}
					gestor={gestor}
					inicial={inicial?.dados}
					imovelInicial={propriedade?.dados}
					conjugesIniciais={conjuges}
					paresIniciais={pares}
				/>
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
