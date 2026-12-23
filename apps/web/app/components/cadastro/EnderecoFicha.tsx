"use client";

import { useEffect, useRef, useState } from "react";

import { CEP_INDISPONIVEL, CEP_PREENCHIDO, CepNaoEncontrado, consultarCep } from "@/lib/cep";
import { formatarCampo } from "@/lib/contato";

import { CAMPOS_ENDERECO, erroDoCampo } from "./campos";

import type { RegistrationDraftData } from "@crm/shared";

import type { CaminhoDoCampo } from "./campos";

/**
 * Address of one person in the public ficha. A complete CEP fills in the street, neighbourhood,
 * city and state (ViaCEP), and every field stays editable. Google suggestions are for staff only:
 * anyone with the link would spend the agency's quota.
 *
 * @param props - Component props.
 * @param props.pessoa - Values of the draft.
 * @param props.setPessoa - Updates the values.
 * @param props.erros - Messages by field name.
 * @param props.aoSair - Called when a field loses the focus, to check what was typed.
 * @param props.prefixo - `conjuge.` for the spouse, empty for the person.
 *
 * @returns The rendered fields.
 */
export default function EnderecoFicha({
	pessoa,
	setPessoa,
	erros,
	aoSair,
	prefixo,
}: {
	pessoa: RegistrationDraftData;
	setPessoa: (atualizar: (atual: RegistrationDraftData) => RegistrationDraftData) => void;
	erros: Record<string, string>;
	aoSair: (caminho: CaminhoDoCampo) => void;
	prefixo: string;
}) {
	const [aviso, setAviso] = useState("");
	const consulta = useRef<AbortController>(null);
	useEffect(() => () => consulta.current?.abort(), []);

	async function preencherPeloCep(cep: string) {
		consulta.current?.abort();
		const digitos = cep.replaceAll(/\D/g, "");
		if (digitos.length !== 8) {
			setAviso("");
			return;
		}
		const atual = new AbortController();
		consulta.current = atual;
		setAviso("Consultando endereço…");
		try {
			const encontrado = await consultarCep(digitos, atual.signal);
			if (atual.signal.aborted) return;
			setPessoa((antes) => ({ ...antes, endereco: { ...antes.endereco, ...encontrado } }));
			setAviso(CEP_PREENCHIDO);
		} catch (erro) {
			if (!atual.signal.aborted)
				setAviso(erro instanceof CepNaoEncontrado ? erro.message : CEP_INDISPONIVEL);
		}
	}

	return (
		<>
			{erros[`${prefixo}endereco`] && (
				<small role="alert">Endereço: {erros[`${prefixo}endereco`]}</small>
			)}
			<div className="crm-form-grid">
				{CAMPOS_ENDERECO.map(([campo, rotulo, tipo]) => {
					const valor = pessoa.endereco?.[campo] ?? "";
					const erroAtual = erros[`${prefixo}endereco.${campo}`];
					// O CEP preenche campos sem passar por eles: o aviso de "obrigatório" sai na hora.
					const erro = erroAtual && valor ? erroDoCampo(pessoa, `endereco.${campo}`) : erroAtual;
					return (
						<label key={campo} className="crm-field">
							{rotulo}
							<input
								value={valor}
								inputMode={campo === "cep" ? "numeric" : undefined}
								onChange={(evento) => {
									const texto = formatarCampo(evento.target.value, tipo);
									setPessoa((antes) => ({
										...antes,
										endereco: { ...antes.endereco, [campo]: texto },
									}));
									if (campo === "cep") void preencherPeloCep(texto);
								}}
								onBlur={() => aoSair(`endereco.${campo}`)}
								aria-invalid={Boolean(erro)}
							/>
							{erro && <small role="alert">{erro}</small>}
						</label>
					);
				})}
			</div>
			<p className="crm-muted" role="status">
				{aviso}
			</p>
		</>
	);
}
