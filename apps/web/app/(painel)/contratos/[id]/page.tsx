import { notFound } from "next/navigation";

import {
	agreementDetailResponse,
	agreementSettingsResponse,
	contactDetailResponse,
	contactSpouseResponse,
	formOptionsResponse,
	propertyDetailResponse,
} from "@crm/shared";

import ContratoEditor from "@/app/components/ContratoEditor";
import ContratoExternoEditor from "@/app/components/ContratoExternoEditor";
import { buscarApi, buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import { pessoaDoContato } from "@/lib/contrato";

import type { AgreementParty } from "@crm/shared";

/**
 * Party of an external rental qualified from its contact (and the linked spouse), for the rental
 * form; the contract keeps what was typed when the contact is not available.
 *
 * @param parte - Party as the external contract stored it.
 * @param parte.contato_id - Contact id.
 *
 * @returns The qualified party.
 */
async function completarParte<Parte extends { contato_id: string | null }>(
	parte: Parte,
): Promise<Parte | (AgreementParty & { contato_id: string })> {
	const [contato, vinculo] = await Promise.all([
		buscarApi(`/contatos/${String(parte.contato_id)}`, contactDetailResponse),
		buscarApi(`/contatos/${String(parte.contato_id)}/conjuges`, contactSpouseResponse),
	]);
	if (!contato) return parte;
	const parceiro = vinculo?.dados.conjuge_id;
	const conjuge = parceiro ? await buscarApi(`/contatos/${parceiro}`, contactDetailResponse) : null;
	return {
		...pessoaDoContato(contato.dados),
		contato_id: contato.dados.id,
		conjuge: conjuge ? pessoaDoContato(conjuge.dados) : null,
	};
}

/**
 * Edit a contract: the form that matches its modality, or the external contract's data.
 *
 * @param props - Page props.
 * @param props.params - Route parameters.
 *
 * @returns The page.
 */
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const { id } = await params;
	if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
	const [config, opcoes, resposta] = await Promise.all([
		buscarApiObrigatoria("/contratos/configuracao", agreementSettingsResponse),
		buscarApiObrigatoria("/opcoes-cadastro", formOptionsResponse),
		buscarApi(`/contratos/${id}`, agreementDetailResponse),
	]);
	if (!resposta) notFound();
	const dados = resposta.dados.dados;
	const gestor = ["administrador", "gerente"].includes(usuario.perfil);
	// Locação externa antiga, sem os dados da locação: o formulário parte dos contatos.
	if (dados.externo && dados.modalidade === "locacao" && !("garantia" in dados))
		[dados.locadores, dados.locatarios] = await Promise.all([
			Promise.all(dados.locadores.map(completarParte)),
			Promise.all(dados.locatarios.map(completarParte)),
		]);
	const imovel =
		dados.externo && dados.modalidade === "locacao" ?
			await buscarApi(`/imoveis/${dados.imovel_id}`, propertyDetailResponse)
		:	null;
	return (
		<main>
			{dados.modalidade !== "locacao" ?
				<ContratoExternoEditor
					modalidade={dados.modalidade}
					externo={dados.externo}
					opcoes={opcoes}
					inicial={resposta.dados}
				/>
			:	<ContratoEditor
					config={config.dados}
					opcoes={opcoes}
					gestor={gestor}
					inicial={resposta.dados}
					enderecoInicial={
						imovel ?
							[
								imovel.dados.logradouro,
								imovel.dados.numero,
								imovel.dados.bairro,
								imovel.dados.cidade,
								imovel.dados.estado,
							]
								.filter(Boolean)
								.join(", ")
						:	undefined
					}
				/>
			}
		</main>
	);
}
