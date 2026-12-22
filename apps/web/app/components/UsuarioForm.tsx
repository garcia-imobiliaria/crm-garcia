"use client";

import { useState } from "react";

import { createUserResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { mensagemDeErro } from "./tipos";

import type { SubmitEvent } from "react";

/**
 * Form that creates a team member's account.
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
		try {
			await enviarApi("/usuarios", createUserResponse, { body: dados });
			form.reset();
			setSucesso("Usuário cadastrado. Ele já pode entrar no painel.");
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setEnviando(false);
		}
	}
	return (
		<form onSubmit={salvar} className="max-w-lg bg-(--fundo-ffffff) border rounded p-5 grid gap-4">
			{erro && (
				<p role="alert" className="text-(--texto-bd0913)">
					{erro}
				</p>
			)}
			{sucesso && (
				<p role="status" className="text-(--texto-016630)">
					{sucesso}
				</p>
			)}
			<label>
				Nome
				<input
					name="nome"
					required
					minLength={2}
					maxLength={150}
					autoComplete="name"
					className="w-full border rounded p-2 mt-1"
				/>
			</label>
			<label>
				E-mail
				<input
					name="email"
					type="email"
					required
					maxLength={150}
					autoComplete="email"
					className="w-full border rounded p-2 mt-1"
				/>
			</label>
			<label>
				Senha inicial
				<input
					name="senha"
					type="password"
					required
					minLength={8}
					maxLength={72}
					autoComplete="new-password"
					className="w-full border rounded p-2 mt-1"
				/>
			</label>
			<label>
				Perfil
				<select name="perfil" defaultValue="corretor" className="w-full border rounded p-2 mt-1">
					<option value="corretor">Corretor</option>
					<option value="gerente">Gerente</option>
					<option value="marketing">Marketing</option>
					<option value="financeiro">Financeiro</option>
					<option value="administrador">Administrador</option>
				</select>
			</label>
			<button
				disabled={enviando}
				className="bg-(--fundo-1447e6) text-(--texto-ffffff) rounded p-2 disabled:opacity-50"
			>
				{enviando ? "Cadastrando…" : "Cadastrar usuário"}
			</button>
		</form>
	);
}
