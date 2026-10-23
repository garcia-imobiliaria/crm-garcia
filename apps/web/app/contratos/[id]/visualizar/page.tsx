import { notFound } from "next/navigation";
import ContratoPdfAbrir from "@/app/components/ContratoPdfAbrir";
import { buscarApi, exigirPerfil } from "@/lib/api-server";
import type { ParametrosBusca } from "@/lib/tipos";
import { agreementDetailResponse } from "@crm/shared";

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
	const q = await searchParams;
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	const r = await buscarApi(`/contratos/${id}`, agreementDetailResponse);
	if (!r) notFound();
	const c = r.dados;
	const arquivoId = typeof q.arquivo === "string" ? q.arquivo : "";
	const versao = typeof q.versao === "string" ? q.versao : String(c.versao);
	if (q.tipo === "administracao" && !arquivoId) {
		if (!c.versoes.some((v) => String(v.versao) === versao)) notFound();
		return (
			<ContratoPdfAbrir
				src={`/api/contratos/${id}/baixar/pdf?tipo=administracao&visualizar=1&versao=${versao}`}
			/>
		);
	}
	// Contrato externo: o arquivo atual; gerado: a versão pedida.
	const atual = c.arquivos.find(
		(a) =>
			a.categoria === "contrato" &&
			(c.dados.externo ? a.versao <= c.versao : a.versao === c.versao),
	);
	const arquivo = arquivoId
		? c.arquivos.find((a) => a.id === arquivoId)
		: !q.versao
			? atual
			: undefined;
	if (arquivoId && !arquivo) notFound();
	if (!arquivo && !c.versoes.some((v) => String(v.versao) === versao)) notFound();
	if (!arquivo && c.dados.externo) notFound();
	const src = arquivo
		? `/api/contratos/${id}/documentos/${arquivo.id}?visualizar=1&formato=pdf`
		: `/api/contratos/${id}/baixar/pdf?visualizar=1&versao=${versao}`;
	return <ContratoPdfAbrir src={src} />;
}
