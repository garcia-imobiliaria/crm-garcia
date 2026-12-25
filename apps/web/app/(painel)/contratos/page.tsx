import Link from "next/link";
import { Suspense } from "react";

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
import EsqueletoContratos from "@/app/components/EsqueletoContratos";
import VistoriaEditor from "@/app/components/VistoriaEditor";
import { buscarApi, buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import type { AgreementDetail, AgreementKind } from "@crm/shared";

import type { ParametrosBusca } from "@/lib/tipos";

const MODALIDADES: Record<AgreementKind, string> = {
	venda: "Venda",
	locacao: "Locação",
	temporada: "Temporada",
};

/**
 * Contracts of a modality and, when the address points to one of them, its details. A contract
 * outside the list is not asked for.
 *
 * @param modalidade - Modality of the address.
 * @param contrato - `contrato` of the query string.
 *
 * @returns The list, the selected id and its details.
 */
async function carregarContratos(modalidade: AgreementKind, contrato: ParametrosBusca[string]) {
	const lista = await buscarApiObrigatoria(
		`/contratos?modalidade=${modalidade}`,
		agreementListResponse,
	);
	const selecionado =
		typeof contrato === "string" && lista.dados.some((item) => item.id === contrato) ?
			contrato
		:	null;
	const inicial =
		selecionado ? await buscarApi(`/contratos/${selecionado}`, agreementDetailResponse) : null;
	return { dados: lista.dados, selecionado, inicial };
}

/**
 * Property of the selected contract.
 *
 * @param contrato - Selected contract, if any.
 *
 * @returns The property, or null.
 */
async function carregarImovel(contrato: AgreementDetail | undefined) {
	return contrato ? buscarApi(`/imoveis/${contrato.imovel_id}`, propertyDetailResponse) : null;
}

/**
 * Spouses of the participants of an external contract, as the contact records link them.
 *
 * @param contrato - Selected contract, if any.
 *
 * @returns The spouse's name and id by participant id.
 */
async function carregarConjuges(contrato: AgreementDetail | undefined) {
	const conjuges: Record<string, string> = {},
		pares: Record<string, string> = {};
	if (contrato?.dados.externo)
		await Promise.all(
			[...contrato.dados.locadores, ...contrato.dados.locatarios].map(async (parte) => {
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
	return { conjuges, pares };
}

/**
 * Month and order fields, contract list and the selected contract of a modality.
 *
 * @param props - Component props.
 * @param props.modalidade - Modality listed.
 * @param props.contrato - `contrato` of the query string.
 * @param props.gestor - Management: sees downloads and documents.
 * @param props.salvo - The contract was just saved.
 *
 * @returns The rendered element.
 */
async function ContratosDaModalidade({
	modalidade,
	contrato,
	gestor,
	salvo,
}: {
	modalidade: AgreementKind;
	contrato: ParametrosBusca[string];
	gestor: boolean;
	salvo: boolean;
}) {
	const { dados, selecionado, inicial } = await carregarContratos(modalidade, contrato);
	const [propriedade, { conjuges, pares }] = await Promise.all([
		carregarImovel(inicial?.dados),
		carregarConjuges(inicial?.dados),
	]);
	return (
		<ContratosPainel
			key={`${modalidade}:${selecionado ?? ""}:${String(salvo)}`}
			dados={dados}
			modalidade={modalidade}
			gestor={gestor}
			salvo={salvo}
			inicial={inicial?.dados}
			imovelInicial={propriedade?.dados}
			conjugesIniciais={conjuges}
			paresIniciais={pares}
		/>
	);
}

/**
 * Contracts: the three modalities, and the panel of the chosen one with the selected contract,
 * its documents and downloads; with `vistoria=1`, the inspection rooms of its property. The role is
 * checked before anything is sent; then the heading and the buttons show at once and only the list
 * waits for the API, behind an outline that returns when the address changes.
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
	if (parametros.vistoria === "1") {
		const { selecionado, inicial } =
			modalidade ?
				await carregarContratos(modalidade, parametros.contrato)
			:	{ selecionado: null, inicial: null };
		const propriedade = await carregarImovel(inicial?.dados);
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
			{modalidade ?
				<Suspense
					key={`${modalidade}:${String(parametros.contrato ?? "")}`}
					fallback={
						<EsqueletoContratos
							modalidade={modalidade}
							comContrato={typeof parametros.contrato === "string"}
						/>
					}
				>
					<ContratosDaModalidade
						modalidade={modalidade}
						contrato={parametros.contrato}
						gestor={gestor}
						salvo={parametros.salvo === "1"}
					/>
				</Suspense>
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
