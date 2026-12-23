"use client";

import { useCallback, useEffect, useId, useState } from "react";

import { registrationLinkCreatedResponse, registrationLinkListResponse } from "@crm/shared";

import { chamarApi } from "@/lib/api-client";

import ListaLinksFicha from "./ListaLinksFicha";
import SeletorGarantia from "./SeletorGarantia";

import type { RegistrationLinkInput, RegistrationLinkRecord } from "@crm/shared";

import type { Garantia } from "./SeletorGarantia";

/**
 * Links de ficha of a contact: one that completes the contact itself (only people, not companies)
 * and one for the guarantor of this tenant, with the links already created.
 *
 * @param props - Component props.
 * @param props.contatoId - Contact id.
 * @param props.empresa - The contact is a company.
 *
 * @returns The rendered section.
 */
export default function FichaCadastralContato({
	contatoId,
	empresa,
}: {
	contatoId: string;
	empresa: boolean;
}) {
	const titulo = useId();
	const [links, setLinks] = useState<RegistrationLinkRecord[] | null>(null);
	const [garantia, setGarantia] = useState<Garantia>("fiador");
	const [erro, setErro] = useState("");
	const [ocupado, setOcupado] = useState(false);
	const carregar = useCallback(async () => {
		const resposta = await chamarApi(
			`/cadastro/links?contato_id=${contatoId}`,
			registrationLinkListResponse,
			{ method: "GET" },
		);
		if (resposta.ok) setLinks(resposta.dados.dados);
		else setErro(resposta.mensagem);
	}, [contatoId]);
	useEffect(() => {
		const iniciar = async () => carregar();
		void iniciar();
	}, [carregar]);
	async function criar(corpo: RegistrationLinkInput) {
		setOcupado(true);
		setErro("");
		const resposta = await chamarApi("/cadastro/links", registrationLinkCreatedResponse, {
			body: corpo,
		});
		if (resposta.ok) await carregar();
		else setErro(resposta.mensagem);
		setOcupado(false);
	}
	return (
		<section className="crm-sheet" aria-labelledby={titulo}>
			<h2 id={titulo}>Ficha cadastral</h2>
			<div className="grid gap-4">
				{!empresa && (
					<>
						<p className="crm-muted">
							Envie um link para esta pessoa preencher os dados e anexar os documentos. Depois de
							aprovada, a ficha completa este contato.
						</p>
						<SeletorGarantia valor={garantia} aoEscolher={setGarantia} />
					</>
				)}
				<div className="crm-actions">
					{!empresa && (
						<button
							type="button"
							className="crm-primary"
							disabled={ocupado}
							onClick={() =>
								void criar({ papel: "locatario", modalidade: garantia, contato_id: contatoId })
							}
						>
							Criar link para este contato
						</button>
					)}
					<button
						type="button"
						className="crm-secondary"
						disabled={ocupado}
						onClick={() => void criar({ papel: "fiador", locatario_contato_id: contatoId })}
					>
						Criar link do fiador
					</button>
				</div>
				{links && <ListaLinksFicha links={links} aoMudar={() => void carregar()} />}
				{erro && <p role="alert">{erro}</p>}
			</div>
		</section>
	);
}
