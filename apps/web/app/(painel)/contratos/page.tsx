import Link from "next/link";
import VistoriaEditor from "@/app/components/VistoriaEditor";
import ContratosPainel from "@/app/components/ContratosPainel";
import DownloadContratoBase from "@/app/components/DownloadContratoBase";
import { buscarApi, buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import type { ParametrosBusca } from "@/lib/tipos";
import {
	featureCatalogResponse,
	agreementListResponse,
	agreementDetailResponse,
	propertyDetailResponse,
	contactSpouseResponse,
	contactDetailResponse,
	type AgreementKind,
} from "@crm/shared";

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
	const selecionado =
		typeof q.contrato === "string" && lista?.dados.some((c) => c.id === q.contrato)
			? q.contrato
			: null;
	const inicial = selecionado
		? await buscarApi(`/contratos/${selecionado}`, agreementDetailResponse)
		: null;
	const propriedade = inicial
		? await buscarApi(`/imoveis/${inicial.dados.imovel_id}`, propertyDetailResponse)
		: null;
	if (q.vistoria === "1") {
		const retorno = mod
			? `/contratos?modalidade=${mod}${selecionado ? `&contrato=${selecionado}` : ""}`
			: "/contratos";
		const catalogo =
			inicial && propriedade && mod !== "venda"
				? await buscarApiObrigatoria("/caracteristicas", featureCatalogResponse)
				: null;
		return (
			<main className="min-h-screen bg-gray-50 p-4 sm:p-8">
				<Link href={retorno} className="crm-back-link">
					← Voltar ao contrato
				</Link>
				<h1 className="text-2xl font-bold text-gray-800 mt-2 mb-6">
					Características para vistoria
				</h1>
				{catalogo && propriedade ? (
					<VistoriaEditor
						key={propriedade.dados.id}
						imovel={propriedade.dados}
						catalogo={catalogo}
						retorno={retorno}
					/>
				) : (
					<p role="alert">
						Não foi possível encontrar o imóvel deste contrato para editar a vistoria.
					</p>
				)}
			</main>
		);
	}
	const conjuges: Record<string, string> = {},
		pares: Record<string, string> = {};
	if (inicial?.dados.dados.externo)
		await Promise.all(
			[...inicial.dados.dados.locadores, ...inicial.dados.dados.locatarios].map(async (c) => {
				if (!c.contato_id) return;
				const v = await buscarApi(`/contatos/${c.contato_id}/conjuges`, contactSpouseResponse);
				if (v?.dados.conjuge_id) {
					pares[c.contato_id] = v.dados.conjuge_id;
					const pessoa = await buscarApi(`/contatos/${v.dados.conjuge_id}`, contactDetailResponse);
					if (pessoa) conjuges[c.contato_id] = pessoa.dados.nome;
				} else if (v?.dados.sem_acesso) conjuges[c.contato_id] = "Acesso restrito";
			}),
		);
	return (
		<main>
			{q.vistoriaPendente === "1" && (
				<p role="status">
					Características enviadas para aprovação. O contrato continua selecionado.
				</p>
			)}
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
							<Link href={`/contratos/novo?modalidade=${mod}&externo=1`} className="crm-secondary">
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
				<ContratosPainel
					key={`${mod}:${selecionado ?? ""}`}
					dados={lista.dados}
					modalidade={mod}
					gestor={gestor}
					inicial={inicial?.dados}
					imovelInicial={propriedade?.dados}
					conjugesIniciais={conjuges}
					paresIniciais={pares}
				/>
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
	);
}
