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
 * @param props.searchParams - Query string: `versao` or `arquivo`.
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
	const arquivoId = typeof parametros.arquivo === "string" ? parametros.arquivo : "";
	const versao =
		typeof parametros.versao === "string" ? parametros.versao : String(contrato.versao);
	if (parametros.tipo === "administracao" && !arquivoId) {
		if (!contrato.versoes.some((registro) => String(registro.versao) === versao)) notFound();
		return (
			<ContratoPdfAbrir
				src={`/api/contratos/${id}/baixar/pdf?tipo=administracao&visualizar=1&versao=${versao}`}
			/>
		);
	}
	// Contrato externo: o arquivo atual; gerado: a versão pedida.
	const atual = contrato.arquivos.find(
		(anexo) =>
			anexo.categoria === "contrato" &&
			(contrato.dados.externo ? anexo.versao <= contrato.versao : anexo.versao === contrato.versao),
	);
	const arquivo =
		arquivoId ? contrato.arquivos.find((anexo) => anexo.id === arquivoId)
		: !parametros.versao ? atual
		: undefined;
	if (arquivoId && !arquivo) notFound();
	if (!arquivo && !contrato.versoes.some((registro) => String(registro.versao) === versao))
		notFound();
	if (!arquivo && contrato.dados.externo) notFound();
	const endereco =
		arquivo ?
			`/api/contratos/${id}/documentos/${arquivo.id}?visualizar=1&formato=pdf`
		:	`/api/contratos/${id}/baixar/pdf?visualizar=1&versao=${versao}`;
	return <ContratoPdfAbrir src={endereco} />;
}
