"use client";

import { useState } from "react";

import { registrationDocumentResponse } from "@crm/shared";

import { enviarArquivo } from "@/lib/api-client";

import { mensagemDeErro } from "../tipos";

import { DOCUMENTOS_PESSOA } from "./campos";

import type { PessoaDocumento } from "./campos";

/** One document already sent, as the public form lists it. */
export interface DocumentoEnviado {
	pessoa: PessoaDocumento;
	tipo: string;
	nome: string;
}

/**
 * Upload slots of the documents of one person; each file is sent as soon as it is picked and a new
 * file replaces the previous one.
 *
 * @param props - Component props.
 * @param props.token - Token of the link.
 * @param props.pessoa - Whose documents these are.
 * @param props.casado - Also asks for the marriage certificate.
 * @param props.enviados - Documents already stored.
 * @param props.aoEnviar - Called with the stored document after a successful upload.
 * @param props.erros - Messages by field name, from the last submit.
 *
 * @returns The rendered fieldset.
 */
export default function DocumentosFicha({
	token,
	pessoa,
	casado,
	enviados,
	aoEnviar,
	erros,
}: {
	token: string;
	pessoa: PessoaDocumento;
	casado: boolean;
	enviados: DocumentoEnviado[];
	aoEnviar: (documento: DocumentoEnviado) => void;
	erros: Record<string, string>;
}) {
	const [enviando, setEnviando] = useState("");
	const [falha, setFalha] = useState("");
	const prefixo = pessoa === "conjuge" ? "documento.conjuge." : "documento.";
	const tipos: readonly (readonly [string, string])[] = [
		...DOCUMENTOS_PESSOA,
		...(casado && pessoa === "principal" ?
			([["certidao_casamento", "Certidão de casamento"]] as const)
		:	[]),
	];
	async function enviar(tipo: string, arquivo: File | undefined) {
		if (!arquivo) return;
		setEnviando(tipo);
		setFalha("");
		try {
			const resposta = await enviarArquivo(
				`/publico/cadastros/${token}/documentos/${pessoa}/${tipo}`,
				registrationDocumentResponse,
				arquivo,
			);
			aoEnviar({ pessoa, tipo, nome: resposta.dados.nome });
		} catch (erro) {
			setFalha(mensagemDeErro(erro));
		} finally {
			setEnviando("");
		}
	}
	return (
		<fieldset className="crm-ficha-grupo">
			<legend>
				Documentos{pessoa === "conjuge" ? " do cônjuge" : ""} (PDF, JPEG, PNG ou WebP, até 10 MB)
			</legend>
			{tipos.map(([tipo, rotulo]) => {
				const enviado = enviados.find(
					(documento) => documento.pessoa === pessoa && documento.tipo === tipo,
				);
				const erro = erros[`${prefixo}${tipo}`];
				const idRotulo = `${pessoa}-${tipo}-rotulo`;
				return (
					<div key={tipo} className="crm-field">
						<span id={idRotulo}>{rotulo}</span>
						<label className="crm-secondary crm-arquivo">
							<input
								type="file"
								className="sr-only"
								aria-labelledby={idRotulo}
								aria-invalid={Boolean(erro)}
								accept="application/pdf,image/jpeg,image/png,image/webp"
								disabled={enviando === tipo}
								onChange={(evento) => {
									void enviar(tipo, evento.target.files?.[0]);
									evento.target.value = "";
								}}
							/>
							{enviado ? "Trocar arquivo" : "Escolher arquivo"}
						</label>
						<small>
							{enviando === tipo ?
								"Enviando..."
							: enviado ?
								`Enviado: ${enviado.nome}`
							:	"Nenhum arquivo enviado."}
						</small>
						{erro && <small role="alert">{erro}</small>}
					</div>
				);
			})}
			{falha && <p role="alert">{falha}</p>}
		</fieldset>
	);
}
