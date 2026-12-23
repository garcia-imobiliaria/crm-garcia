"use client";

import { useState } from "react";

import { createUserResponse } from "@crm/shared";

import { chamarApi } from "@/lib/api-client";

import type { SubmitEvent } from "react";

/**
 * Form that invites a team member: they create their own password from the e-mailed link.
 *
 * @returns The rendered element.
 */
export default function UsuarioForm() {
	const [enviando, setEnviando] = useState(false);
	const [erro, setErro] = useState("");
	const [sucesso, setSucesso] = useState("");
	async function salvar(evento: SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		const form = evento.currentTarget;
		const dados = Object.fromEntries(new FormData(form));
		setEnviando(true);
		setErro("");
		setSucesso("");
		const resposta = await chamarApi("/usuarios", createUserResponse, { body: dados });
		setEnviando(false);
		if (!resposta.ok) {
			setErro(resposta.mensagem);
			return;
		}
		form.reset();
		const conta = resposta.dados.dados;
		if (conta.convite_enviado)
			setSucesso(`Convite enviado para ${conta.email}. O link vale por 7 dias.`);
		else
			setErro(
				`A conta de ${conta.nome} foi criada, mas o e-mail não foi enviado. Abra a conta em Usuários e use "Reenviar convite".`,
			);
	}
	return (
		<form onSubmit={salvar} className="crm-sheet crm-usuario-form">
			{erro && <p role="alert">{erro}</p>}
			{sucesso && <p role="status">{sucesso}</p>}
			<p className="crm-usuario-ajuda">
				A pessoa recebe um e-mail com um link para criar a própria senha.
			</p>
			<label>
				Nome
				<input name="nome" required minLength={2} maxLength={150} autoComplete="name" />
			</label>
			<label>
				E-mail
				<input name="email" type="email" required maxLength={150} autoComplete="email" />
			</label>
			<label>
				Perfil
				<select name="perfil" defaultValue="corretor">
					<option value="corretor">Corretor</option>
					<option value="gerente">Gerente</option>
					<option value="marketing">Marketing</option>
					<option value="financeiro">Financeiro</option>
					<option value="administrador">Administrador</option>
				</select>
			</label>
			<button className="crm-primary" disabled={enviando}>
				{enviando ? "Enviando…" : "Enviar convite"}
			</button>
		</form>
	);
}
