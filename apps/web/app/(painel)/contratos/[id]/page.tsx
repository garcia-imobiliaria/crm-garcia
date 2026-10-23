import { pessoaDoContato } from "@/lib/contrato";
import { notFound } from "next/navigation";
import ContratoEditor from "@/app/components/ContratoEditor";
import ContratoExternoEditor from "@/app/components/ContratoExternoEditor";
import { buscarApi, buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import {
	agreementDetailResponse,
	contactDetailResponse,
	contactSpouseResponse,
	propertyDetailResponse,
	agreementSettingsResponse,
	formOptionsResponse,
} from "@crm/shared";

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
	const [config, opcoes, r] = await Promise.all([
		buscarApiObrigatoria("/contratos/configuracao", agreementSettingsResponse),
		buscarApiObrigatoria("/opcoes-cadastro", formOptionsResponse),
		buscarApi(`/contratos/${id}`, agreementDetailResponse),
	]);
	if (!r) notFound();
	const d = r.dados.dados;
	const gestor = ["administrador", "gerente"].includes(usuario.perfil);
	if (d.externo && d.modalidade === "locacao" && !("garantia" in d)) {
		const completar = async (p: (typeof d.locadores)[number]) => {
			const [contato, vinculo] = await Promise.all([
				buscarApi(`/contatos/${p.contato_id}`, contactDetailResponse),
				buscarApi(`/contatos/${p.contato_id}/conjuges`, contactSpouseResponse),
			]);
			if (!contato) return p;
			const parceiro = vinculo?.dados.conjuge_id;
			const conjuge = parceiro
				? await buscarApi(`/contatos/${parceiro}`, contactDetailResponse)
				: null;
			return {
				...pessoaDoContato(contato.dados),
				contato_id: contato.dados.id,
				conjuge: conjuge ? pessoaDoContato(conjuge.dados) : null,
			};
		};
		[d.locadores, d.locatarios] = await Promise.all([
			Promise.all(d.locadores.map(completar)),
			Promise.all(d.locatarios.map(completar)),
		]);
	}
	const imovel =
		d.externo && d.modalidade === "locacao"
			? await buscarApi(`/imoveis/${d.imovel_id}`, propertyDetailResponse)
			: null;
	return (
		<main>
			{d.modalidade !== "locacao" ? (
				<ContratoExternoEditor
					modalidade={d.modalidade}
					externo={d.externo}
					opcoes={opcoes}
					inicial={r.dados}
				/>
			) : (
				<ContratoEditor
					config={config.dados}
					opcoes={opcoes}
					gestor={gestor}
					inicial={r.dados}
					enderecoInicial={
						imovel
							? [
									imovel.dados.logradouro,
									imovel.dados.numero,
									imovel.dados.bairro,
									imovel.dados.cidade,
									imovel.dados.estado,
								]
									.filter(Boolean)
									.join(", ")
							: undefined
					}
				/>
			)}
		</main>
	);
}
