"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { userResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { NOMES_PERFIS } from "@/lib/perfis";

import { mensagemDeErro } from "./tipos";

import type { SubmitEvent } from "react";

import type { UserRecord } from "@crm/shared";

/** Explains why an administrator's own role and status are locked. */
const AVISO_PROPRIA = "Você não pode desativar nem trocar o perfil da sua própria conta.";

/**
 * Form that edits a team account. An administrator's own role and status are locked, so the
 * panel always keeps an active administrator.
 *
 * @param props - Component props.
 * @param props.conta - Account being edited.
 * @param props.propria - Whether it is the signed-in administrator's own account.
 *
 * @returns The rendered element.
 */
export default function UsuarioEdicaoForm({
	conta,
	propria,
}: {
	conta: UserRecord;
	propria: boolean;
}) {
	const router = useRouter();
	const [enviando, setEnviando] = useState(false);
	const [erro, setErro] = useState("");
	const [sucesso, setSucesso] = useState("");
	async function salvar(evento: SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		const form = new FormData(evento.currentTarget);
		setEnviando(true);
		setErro("");
		setSucesso("");
		try {
			await enviarApi(`/usuarios/${conta.id}`, userResponse, {
				method: "PUT",
				body: {
					nome: form.get("nome"),
					perfil: propria ? conta.perfil : form.get("perfil"),
					ativo: propria || form.get("ativo") === "on",
				},
			});
			setSucesso("Alterações salvas.");
			router.refresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setEnviando(false);
		}
	}
	return (
		<form onSubmit={salvar} className="crm-sheet crm-usuario-form">
			{erro && <p role="alert">{erro}</p>}
			<label>
				Nome
				<input name="nome" required minLength={2} maxLength={150} defaultValue={conta.nome} />
			</label>
			<label>
				Perfil
				<select name="perfil" defaultValue={conta.perfil} disabled={propria}>
					{/* O financeiro ainda não tem o que ver no CRM: só aparece para quem já o tem. */}
					{Object.entries(NOMES_PERFIS)
						.filter(([valor]) => valor !== "financeiro" || conta.perfil === "financeiro")
						.map(([valor, nome]) => (
							<option key={valor} value={valor}>
								{nome}
							</option>
						))}
				</select>
			</label>
			<label className="crm-usuario-ativo">
				<input type="checkbox" name="ativo" defaultChecked={conta.ativo} disabled={propria} />
				Conta ativa
			</label>
			<p className="crm-usuario-ajuda">
				{propria ?
					AVISO_PROPRIA
				:	"Uma conta inativa não entra no painel e sai na hora de quem estiver usando. Nada do que a pessoa cadastrou é apagado."
				}
			</p>
			<button className="crm-primary" disabled={enviando}>
				{enviando ? "Salvando…" : "Salvar alterações"}
			</button>
			{sucesso && <p role="status">{sucesso}</p>}
		</form>
	);
}
