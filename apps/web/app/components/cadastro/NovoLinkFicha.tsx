"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { registrationLinkCreatedResponse } from "@crm/shared";

import { chamarApi } from "@/lib/api-client";

import LinkCriado from "./LinkCriado";

/**
 * Creates a link de ficha for a tenant, with the guarantee the tenant offers.
 *
 * @returns The rendered form.
 */
export default function NovoLinkFicha() {
	const router = useRouter();
	const [modalidade, setModalidade] = useState("fiador");
	const [url, setUrl] = useState("");
	const [erro, setErro] = useState("");
	const [ocupado, setOcupado] = useState(false);
	async function criar() {
		setOcupado(true);
		setErro("");
		const resposta = await chamarApi("/cadastro/links", registrationLinkCreatedResponse, {
			body: { papel: "locatario", modalidade },
		});
		setOcupado(false);
		if (!resposta.ok) {
			setErro(resposta.mensagem);
			return;
		}
		setUrl(resposta.dados.dados.url);
		router.refresh();
	}
	return (
		<section aria-labelledby="novo-link-ficha">
			<h2 id="novo-link-ficha" className="text-xl font-semibold mt-6 mb-2">
				Novo link de ficha
			</h2>
			<label className="crm-field">
				Garantia do locatário
				<select value={modalidade} onChange={(evento) => setModalidade(evento.target.value)}>
					<option value="fiador">Fiador</option>
					<option value="fianca_aluguel">Fiança de aluguel</option>
					<option value="caucao">Caução</option>
				</select>
			</label>
			<button className="crm-primary mt-4" disabled={ocupado} onClick={criar}>
				Criar link
			</button>
			{erro && <p role="alert">{erro}</p>}
			{url && (
				<div className="mt-4">
					<LinkCriado url={url} />
				</div>
			)}
		</section>
	);
}
