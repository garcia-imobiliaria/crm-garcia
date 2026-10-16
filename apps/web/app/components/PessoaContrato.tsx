"use client";

import { useState } from "react";

import { contactDetailResponse, contactSpouseResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { mascaraTelefone } from "@/lib/contato";
import {
	ajustarNacionalidade,
	ESTADOS_CIVIS,
	mascaraCPF,
	pessoaDoContato,
	pessoaVazia,
} from "@/lib/contrato";

import SeletorBusca from "./SeletorBusca";
import { mensagemDeErro } from "./tipos";

import type { FormOptions } from "@crm/shared";

import type { PessoaForm } from "@/lib/contrato";

type Campo =
	| "cpf"
	| "cnpj"
	| "rg"
	| "orgao_expedidor"
	| "nacionalidade"
	| "estado_civil"
	| "profissao"
	| "telefone"
	| "email"
	| "representante"
	| "endereco";

/**
 * Fields of one person of a contract (or of the spouse), filled from a contact and editable. What
 * the contact lacks is completed in the contact when the contract is saved.
 *
 * @param props - Component props.
 * @param props.pessoa - The person.
 * @param props.rotulo - Name of the role, for the labels ("Proprietário", "Cônjuge").
 * @param props.prefixo - Prefix of the error keys (`locadores.0`).
 * @param props.invalidos - Error message per field key.
 * @param props.contatos - Contacts to fill from.
 * @param props.usados - Contact ids already in the contract.
 * @param props.conjuge - The person is a spouse: no person type, no spouse of its own.
 * @param props.semEndereco - The role does not need an address (tenant).
 * @param props.onChange - Receives the new person.
 *
 * @returns The rendered element.
 */
export default function PessoaContrato({
	pessoa,
	rotulo,
	prefixo,
	invalidos,
	contatos,
	usados,
	conjuge = false,
	semEndereco = false,
	onChange,
}: {
	pessoa: PessoaForm;
	rotulo: string;
	prefixo: string;
	invalidos: Record<string, string>;
	contatos: FormOptions["contatos"];
	usados: ReadonlySet<string>;
	conjuge?: boolean;
	semEndereco?: boolean;
	onChange: (p: PessoaForm) => void;
}) {
	const [erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	const aviso = (k: string) =>
		invalidos[`${prefixo}.${k}`] ?
			<b className="crm-field-error-icon" title={invalidos[`${prefixo}.${k}`]} aria-hidden="true">
				!
			</b>
		:	null;
	const erroDe = (k: string) => invalidos[`${prefixo}.${k}`];
	const mudar = (k: Campo, v: string) => onChange({ ...pessoa, [k]: v });
	async function preencher(id: string) {
		setBusy(true);
		setErro("");
		try {
			const r = await enviarApi(`/contatos/${id}`, contactDetailResponse, { method: "GET" });
			if (r) onChange({ ...pessoaDoContato(r.dados), conjuge: pessoa.conjuge ?? null });
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	async function marcarConjuge(ativo: boolean) {
		if (!ativo) {
			onChange({ ...pessoa, conjuge: null });
			return;
		}
		if (!pessoa.contato_id) {
			onChange({ ...pessoa, conjuge: pessoaVazia() });
			return;
		}
		setBusy(true);
		setErro("");
		try {
			const r = await enviarApi(`/contatos/${pessoa.contato_id}/conjuges`, contactSpouseResponse, {
				method: "GET",
			});
			if (!r) return;
			if (r.dados.sem_acesso)
				throw new Error(
					"Este contato tem cônjuge cadastrado sem acesso para o seu usuário. Solicite à gestão.",
				);
			if (r.dados.conjuge_id) {
				const c = await enviarApi(`/contatos/${r.dados.conjuge_id}`, contactDetailResponse, {
					method: "GET",
				});
				onChange({ ...pessoa, conjuge: c ? pessoaDoContato(c.dados) : pessoaVazia() });
			} else onChange({ ...pessoa, conjuge: pessoaVazia() });
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	const campos: [Campo, string][] = [
		...(pessoa.tipo_pessoa === "juridica" ?
			([["cnpj", "CNPJ"]] as [Campo, string][])
		:	([["cpf", "CPF"]] as [Campo, string][])),
		["rg", "RG (opcional)"],
		...(pessoa.rg ? ([["orgao_expedidor", "Órgão expedidor"]] as [Campo, string][]) : []),
		...(pessoa.tipo_pessoa === "juridica" ?
			([["representante", "Representante e qualificação"]] as [Campo, string][])
		:	([
				["nacionalidade", "Nacionalidade"],
				["estado_civil", "Estado civil"],
				["profissao", "Profissão"],
			] as [Campo, string][])),
		["telefone", "Telefone / celular"],
		["email", "E-mail"],
	];
	return (
		<div className="crm-contract-person-fields" aria-busy={busy}>
			{erro && (
				<p role="alert" className="crm-error-banner">
					{erro}
				</p>
			)}
			<SeletorBusca
				label={`${conjuge ? "Selecionar cônjuge cadastrado" : "Preencher a partir de um contato"} (${rotulo})`}
				valor={pessoa.contato_id ?? ""}
				opcoes={contatos
					.filter(
						(c) =>
							c.id === pessoa.contato_id ||
							(!usados.has(c.id) &&
								(!conjuge || (c.tipo_pessoa !== "juridica" && !c.possui_conjuge))),
					)
					.map((c) => ({ value: c.id, label: c.nome }))}
				onChange={(id) => void preencher(id)}
			/>
			<div className="crm-form-grid">
				{!conjuge && (
					<label className="crm-field">
						Pessoa
						<select
							value={pessoa.tipo_pessoa}
							onChange={(e) =>
								onChange({
									...pessoa,
									tipo_pessoa: e.target.value === "juridica" ? "juridica" : "fisica",
									conjuge: null,
								})
							}
						>
							<option value="fisica">Física</option>
							<option value="juridica">Jurídica</option>
						</select>
					</label>
				)}
				<label className="crm-field">
					<span>Nome {aviso("nome")}</span>
					<input
						aria-invalid={!!erroDe("nome")}
						maxLength={200}
						value={pessoa.nome}
						onChange={(e) => onChange({ ...pessoa, nome: e.target.value })}
					/>
				</label>
				<label className="crm-field">
					<span>Tratamento {aviso("tratamento")}</span>
					<select
						aria-invalid={!!erroDe("tratamento")}
						value={pessoa.tratamento}
						onChange={(e) => {
							const t =
								e.target.value === "masculino" || e.target.value === "feminino" ?
									e.target.value
								:	"";
							onChange({
								...pessoa,
								tratamento: t,
								nacionalidade: ajustarNacionalidade(pessoa.nacionalidade, t),
							});
						}}
					>
						<option value="">Selecione</option>
						<option value="masculino">Masculino</option>
						<option value="feminino">Feminino</option>
					</select>
				</label>
				{campos.map(([k, n]) => (
					<label className="crm-field" key={k}>
						<span>
							{n} {aviso(k)}
						</span>
						{k === "estado_civil" ?
							<select
								aria-invalid={!!erroDe(k)}
								value={pessoa[k]}
								onChange={(e) => mudar(k, e.target.value)}
							>
								<option value="">Selecione</option>
								{ESTADOS_CIVIS.map(([v, nome]) => (
									<option key={v} value={v}>
										{nome}
									</option>
								))}
							</select>
						:	<input
								aria-invalid={!!erroDe(k)}
								type={
									k === "telefone" ? "tel"
									: k === "email" ?
										"email"
									:	"text"
								}
								maxLength={200}
								value={pessoa[k]}
								onChange={(e) =>
									mudar(
										k,
										k === "cpf" ? mascaraCPF(e.target.value)
										: k === "telefone" ?
											e.target.value.startsWith("+") ?
												e.target.value
											:	mascaraTelefone(e.target.value, "55")
										:	e.target.value,
									)
								}
							/>
						}
					</label>
				))}
			</div>
			{!semEndereco && (
				<label className="crm-field">
					<span>Endereço completo {aviso("endereco")}</span>
					<input
						aria-invalid={!!erroDe("endereco")}
						maxLength={700}
						value={pessoa.endereco}
						onChange={(e) => mudar("endereco", e.target.value)}
					/>
				</label>
			)}
			{!conjuge && pessoa.tipo_pessoa !== "juridica" && (
				<label className="crm-private-switch">
					<input
						type="checkbox"
						checked={!!pessoa.conjuge}
						disabled={busy}
						onChange={(e) => void marcarConjuge(e.target.checked)}
					/>
					Incluir cônjuge
				</label>
			)}
		</div>
	);
}
