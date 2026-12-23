"use client";

import { formatarCampo } from "@/lib/contato";
import { ajustarNacionalidade } from "@/lib/nacionalidade";

import NacionalidadeCampo from "../NacionalidadeCampo";

import { CAMPOS_PESSOA, ESTADOS_CIVIS, textoDoCampo } from "./campos";
import EnderecoFicha from "./EnderecoFicha";

import type { RegistrationDraftData } from "@crm/shared";

import type { CaminhoDoCampo } from "./campos";

/**
 * Personal and address fields of one person in the public ficha.
 *
 * @param props - Component props.
 * @param props.titulo - Heading of the group (the person or the spouse).
 * @param props.pessoa - Values of the draft.
 * @param props.setPessoa - Updates the values.
 * @param props.erros - Messages by field name.
 * @param props.aoSair - Called when a field loses the focus, to check what was typed.
 * @param props.prefixo - `conjuge.` for the spouse, empty for the person.
 *
 * @returns The rendered fieldset.
 */
export default function CamposPessoaFicha({
	titulo,
	pessoa,
	setPessoa,
	erros,
	aoSair,
	prefixo,
}: {
	titulo: string;
	pessoa: RegistrationDraftData;
	setPessoa: (atualizar: (atual: RegistrationDraftData) => RegistrationDraftData) => void;
	erros: Record<string, string>;
	aoSair: (caminho: CaminhoDoCampo) => void;
	prefixo: string;
}) {
	return (
		<fieldset className="crm-ficha-grupo">
			<legend>{titulo}</legend>
			<div className="crm-form-grid">
				{CAMPOS_PESSOA.map(([campo, rotulo, tipo]) =>
					campo === "nacionalidade" ?
						<div
							key={campo}
							className="crm-field"
							data-invalido={Boolean(erros[`${prefixo}${campo}`])}
						>
							<NacionalidadeCampo
								valor={pessoa.nacionalidade ?? ""}
								tratamento={pessoa.sexo ?? ""}
								onChange={(nacionalidade) => setPessoa((atual) => ({ ...atual, nacionalidade }))}
							/>
							{erros[`${prefixo}${campo}`] && (
								<small role="alert">{erros[`${prefixo}${campo}`]}</small>
							)}
						</div>
					:	<label key={campo} className="crm-field">
							{rotulo}
							<input
								type={
									tipo === "date" ? "date"
									: tipo === "email" ?
										"email"
									:	"text"
								}
								value={textoDoCampo(pessoa, campo)}
								onChange={(evento) => {
									const texto = formatarCampo(evento.target.value, tipo);
									setPessoa((atual) => ({ ...atual, [campo]: texto }));
								}}
								onBlur={() => aoSair(campo)}
								aria-invalid={Boolean(erros[`${prefixo}${campo}`])}
							/>
							{erros[`${prefixo}${campo}`] && (
								<small role="alert">{erros[`${prefixo}${campo}`]}</small>
							)}
						</label>,
				)}
				<label className="crm-field">
					Sexo
					<select
						value={pessoa.sexo ?? ""}
						onChange={(evento) => {
							const sexo = evento.target.value;
							setPessoa((atual) => ({
								...atual,
								nacionalidade:
									atual.nacionalidade && ajustarNacionalidade(atual.nacionalidade, sexo),
								sexo:
									sexo === "masculino" || sexo === "feminino" || sexo === "outro" ?
										sexo
									:	undefined,
							}));
						}}
					>
						<option value="">Selecione</option>
						<option value="masculino">Masculino</option>
						<option value="feminino">Feminino</option>
						<option value="outro">Outro</option>
					</select>
					{erros[`${prefixo}sexo`] && <small role="alert">{erros[`${prefixo}sexo`]}</small>}
				</label>
				<label className="crm-field">
					Estado civil
					<select
						value={pessoa.estado_civil ?? ""}
						onChange={(evento) => {
							const estado = evento.target.value;
							setPessoa((atual) => ({ ...atual, estado_civil: estado }));
						}}
					>
						<option value="">Selecione</option>
						{ESTADOS_CIVIS.map((estado) => (
							<option key={estado}>{estado}</option>
						))}
					</select>
					{erros[`${prefixo}estado_civil`] && (
						<small role="alert">{erros[`${prefixo}estado_civil`]}</small>
					)}
				</label>
			</div>
			<EnderecoFicha
				pessoa={pessoa}
				setPessoa={setPessoa}
				erros={erros}
				aoSair={aoSair}
				prefixo={prefixo}
			/>
		</fieldset>
	);
}
