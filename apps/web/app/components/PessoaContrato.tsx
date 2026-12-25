"use client";

import { useState } from "react";

import { contactDetailResponse, contactSpouseResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { mascaraTelefone } from "@/lib/contato";
import {
	estadoCivilValor,
	ESTADOS_CIVIS,
	mascaraCPF,
	pessoaDoContato,
	pessoaVazia,
} from "@/lib/contrato";
import { ajustarNacionalidade } from "@/lib/nacionalidade";

import NacionalidadeCampo from "./NacionalidadeCampo";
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
	const aviso = (campo: string) =>
		invalidos[`${prefixo}.${campo}`] ?
			<b
				className="crm-field-error-icon"
				title={invalidos[`${prefixo}.${campo}`]}
				aria-hidden="true"
			>
				!
			</b>
		:	null;
	const erroDe = (campo: string) => invalidos[`${prefixo}.${campo}`];
	const mudar = (campo: Campo, valor: string) => onChange({ ...pessoa, [campo]: valor });
	async function preencher(id: string) {
		setBusy(true);
		setErro("");
		try {
			const resposta = await enviarApi(`/contatos/${id}`, contactDetailResponse, { method: "GET" });
			if (resposta)
				onChange({ ...pessoaDoContato(resposta.dados), conjuge: pessoa.conjuge ?? null });
		} catch (falha) {
			setErro(mensagemDeErro(falha));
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
			const resposta = await enviarApi(
				`/contatos/${pessoa.contato_id}/conjuges`,
				contactSpouseResponse,
				{
					method: "GET",
				},
			);
			if (!resposta) return;
			if (resposta.dados.sem_acesso)
				throw new Error(
					"Este contato tem cônjuge cadastrado sem acesso para o seu usuário. Solicite à gestão.",
				);
			if (resposta.dados.conjuge_id) {
				const conjuge = await enviarApi(
					`/contatos/${resposta.dados.conjuge_id}`,
					contactDetailResponse,
					{
						method: "GET",
					},
				);
				onChange({ ...pessoa, conjuge: conjuge ? pessoaDoContato(conjuge.dados) : pessoaVazia() });
			} else onChange({ ...pessoa, conjuge: pessoaVazia() });
		} catch (falha) {
			setErro(mensagemDeErro(falha));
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
						(contato) =>
							contato.id === pessoa.contato_id ||
							(!usados.has(contato.id) &&
								(!conjuge || (contato.tipo_pessoa !== "juridica" && !contato.possui_conjuge))),
					)
					.map((contato) => ({ value: contato.id, label: contato.nome }))}
				onChange={(id) => void preencher(id)}
			/>
			<div className="crm-form-grid">
				{!conjuge && (
					<label className="crm-field">
						Pessoa
						<select
							value={pessoa.tipo_pessoa}
							onChange={(evento) =>
								onChange({
									...pessoa,
									tipo_pessoa: evento.target.value === "juridica" ? "juridica" : "fisica",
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
						onChange={(evento) => onChange({ ...pessoa, nome: evento.target.value })}
					/>
				</label>
				<label className="crm-field">
					<span>Tratamento {aviso("tratamento")}</span>
					<select
						aria-invalid={!!erroDe("tratamento")}
						value={pessoa.tratamento}
						onChange={(evento) => {
							const tipo =
								evento.target.value === "masculino" || evento.target.value === "feminino" ?
									evento.target.value
								:	"";
							onChange({
								...pessoa,
								tratamento: tipo,
								nacionalidade: ajustarNacionalidade(pessoa.nacionalidade, tipo),
							});
						}}
					>
						<option value="">Selecione</option>
						<option value="masculino">Masculino</option>
						<option value="feminino">Feminino</option>
					</select>
				</label>
				{campos.map(([campo, rotulo]) =>
					campo === "nacionalidade" ?
						<NacionalidadeCampo
							key={campo}
							valor={pessoa.nacionalidade}
							tratamento={pessoa.tratamento}
							onChange={(valor) => mudar("nacionalidade", valor)}
						/>
					:	<label className="crm-field" key={campo}>
							<span>
								{rotulo} {aviso(campo)}
							</span>
							{campo === "estado_civil" ?
								<select
									aria-invalid={!!erroDe(campo)}
									value={estadoCivilValor(pessoa[campo]) || pessoa[campo]}
									onChange={(evento) => mudar(campo, evento.target.value)}
								>
									<option value="">Selecione</option>
									{pessoa[campo] && !estadoCivilValor(pessoa[campo]) && (
										<option value={pessoa[campo]}>{pessoa[campo]}</option>
									)}
									{ESTADOS_CIVIS.map(([valor, nome]) => (
										<option key={valor} value={valor}>
											{nome}
										</option>
									))}
								</select>
							:	<input
									aria-invalid={!!erroDe(campo)}
									type={
										campo === "telefone" ? "tel"
										: campo === "email" ?
											"email"
										:	"text"
									}
									maxLength={200}
									value={pessoa[campo]}
									onChange={(evento) =>
										mudar(
											campo,
											campo === "cpf" ? mascaraCPF(evento.target.value)
											: campo === "telefone" ?
												evento.target.value.startsWith("+") ?
													evento.target.value
												:	mascaraTelefone(evento.target.value, "55")
											:	evento.target.value,
										)
									}
								/>
							}
						</label>,
				)}
			</div>
			{!semEndereco && (
				<label className="crm-field">
					<span>Endereço completo {aviso("endereco")}</span>
					<input
						aria-invalid={!!erroDe("endereco")}
						maxLength={700}
						value={pessoa.endereco}
						onChange={(evento) => mudar("endereco", evento.target.value)}
					/>
				</label>
			)}
			{!conjuge && pessoa.tipo_pessoa !== "juridica" && (
				<label className="crm-private-switch">
					<input
						type="checkbox"
						checked={!!pessoa.conjuge}
						disabled={busy}
						onChange={(evento) => void marcarConjuge(evento.target.checked)}
					/>
					Incluir cônjuge
				</label>
			)}
		</div>
	);
}
