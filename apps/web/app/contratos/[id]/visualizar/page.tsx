import { notFound } from "next/navigation";

import { agreementDetailResponse } from "@crm/shared";

import ContratoPdfAbrir from "@/app/components/ContratoPdfAbrir";
import { buscarApi, exigirPerfil } from "@/lib/api-server";

import type { ParametrosBusca } from "@/lib/tipos";

/**
 * Opens the PDF of a contract version, or of an attached file, for management.
 *
 * @param props - Page props.
 * @param props.params - Route parameters.
 * @param props.searchParams - Query string: `versao` or `documento`.
 *
 * @returns The page.
 */
export default async function Pdf({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<ParametrosBusca>;
}) {
	await exigirPerfil(["administrador", "gerente"]);
	const { id } = await params;
	const parametros = await searchParams;
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	const resposta = await buscarApi(`/contratos/${id}`, agreementDetailResponse);
	if (!resposta) notFound();
	const contrato = resposta.dados;
	const documentoId = typeof parametros.documento === "string" ? parametros.documento : "";
	const versao =
		typeof parametros.versao === "string" ? parametros.versao : String(contrato.versao);
	if (parametros.tipo === "administracao" && !documentoId) {
		if (!contrato.versoes.some((registro) => String(registro.versao) === versao)) notFound();
		return (
			<ContratoPdfAbrir
				src={`/api/contratos/${id}/baixar/pdf?tipo=administracao&visualizar=1&versao=${versao}`}
			/>
		);
	}
	// Contrato externo: o documento atual; gerado: a versão pedida.
	const atual = contrato.documentos.find(
		(anexo) =>
			anexo.categoria === "contrato" &&
			(contrato.dados.externo ? anexo.versao <= contrato.versao : anexo.versao === contrato.versao),
	);
	const documento =
		documentoId ? contrato.documentos.find((anexo) => anexo.id === documentoId)
		: !parametros.versao ? atual
		: undefined;
	if (documentoId && !documento) notFound();
	if (!documento && !contrato.versoes.some((registro) => String(registro.versao) === versao))
		notFound();
	if (!documento && contrato.dados.externo) notFound();
	const endereco =
		documento ?
			`/api/contratos/${id}/documentos/${documento.id}?visualizar=1&formato=pdf`
		:	`/api/contratos/${id}/baixar/pdf?visualizar=1&versao=${versao}`;
	return <ContratoPdfAbrir src={endereco} />;
}
