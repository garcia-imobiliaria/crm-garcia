"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import {
	registrationPublicResponse,
	registrationSubmissionResponse,
	TERMOS_DA_FICHA,
	VERSAO_DO_TERMO,
} from "@crm/shared";

import { chamarApi } from "@/lib/api-client";

import { ehCasado, erroDoCampo, pedeConjuge } from "./campos";
import CamposPessoaFicha from "./CamposPessoaFicha";
import DocumentosFicha from "./DocumentosFicha";

import type { RegistrationDraftData } from "@crm/shared";

import type { CaminhoDoCampo } from "./campos";
import type { DocumentoEnviado } from "./DocumentosFicha";

/** What the link shows: its role, the saved draft and the documents already sent. */
interface Formulario {
	papel: "locatario" | "fiador";
	contatoNome: string | null;
	locatarioNome: string | null;
	expiraEm: string;
	enviado: boolean;
	documentos: DocumentoEnviado[];
}

/**
 * Public ficha cadastral, opened by a link without an account: loads the saved draft, saves it,
 * takes the documents and sends everything for review.
 *
 * @param props - Component props.
 * @param props.token - Token from the address.
 *
 * @returns The page content.
 */
export default function FichaPublica({ token }: { token: string }) {
	const [formulario, setFormulario] = useState<Formulario | null>(null);
	const [indisponivel, setIndisponivel] = useState("");
	const [dados, setDados] = useState<RegistrationDraftData>({});
	const [erros, setErros] = useState<Record<string, string>>({});
	const [recusas, setRecusas] = useState(0);
	const [mensagem, setMensagem] = useState("");
	const [ocupado, setOcupado] = useState(false);
	const [concluido, setConcluido] = useState(false);
	const [aceito, setAceito] = useState(false);
	const formRef = useRef<HTMLFormElement>(null);
	// Depois de um envio recusado, o foco vai ao primeiro campo com problema.
	useEffect(() => {
		if (recusas)
			formRef.current
				?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalido="true"] button')
				?.focus();
	}, [recusas]);
	useEffect(() => {
		let ativo = true;
		const abrir = async () => {
			const resposta = await chamarApi(`/publico/cadastros/${token}`, registrationPublicResponse, {
				method: "GET",
			});
			if (!ativo) return;
			if (!resposta.ok) {
				setIndisponivel(
					resposta.status === 404 ?
						"Este link expirou, foi revogado ou não é válido. Solicite um novo à imobiliária."
					:	resposta.mensagem,
				);
				return;
			}
			const { dados: aberto } = resposta.dados;
			setDados(aberto.dados);
			setConcluido(aberto.enviado);
			setFormulario({
				papel: aberto.papel,
				contatoNome: aberto.contato_nome,
				locatarioNome: aberto.locatario_nome,
				expiraEm: aberto.expira_em,
				enviado: aberto.enviado,
				documentos: aberto.documentos,
			});
		};
		void abrir();
		return () => {
			ativo = false;
		};
	}, [token]);
	if (indisponivel)
		return (
			<section className="crm-public-card">
				<h1>Link indisponível</h1>
				<p role="alert">{indisponivel}</p>
			</section>
		);
	if (!formulario) return <p className="crm-public-card">Carregando...</p>;
	if (concluido)
		return (
			<section className="crm-public-card">
				<h1>Cadastro enviado</h1>
				<p>Recebemos seus dados. A imobiliária vai analisá-los e entrar em contato se precisar.</p>
			</section>
		);
	const casado = ehCasado(dados.estado_civil);
	const comConjuge = pedeConjuge(dados.estado_civil);
	async function salvar() {
		return chamarApi(`/publico/cadastros/${token}`, registrationSubmissionResponse, {
			method: "PUT",
			body: { dados },
		});
	}
	function recusar(campos: Record<string, string> = {}) {
		setErros(campos);
		setRecusas((total) => total + 1);
	}
	function conferir(prefixo: string, pessoa: RegistrationDraftData, campo: CaminhoDoCampo) {
		setErros((atuais) => ({ ...atuais, [`${prefixo}${campo}`]: erroDoCampo(pessoa, campo) }));
	}
	async function enviar() {
		setOcupado(true);
		setErros({});
		setMensagem("");
		const salvo = await salvar();
		if (!salvo.ok) {
			setMensagem(salvo.mensagem);
			recusar(salvo.campos);
			setOcupado(false);
			return;
		}
		const resposta = await chamarApi(
			`/publico/cadastros/${token}/enviar`,
			registrationSubmissionResponse,
			{ body: aceito ? { termo_versao: VERSAO_DO_TERMO } : {} },
		);
		setOcupado(false);
		if (resposta.ok) {
			setConcluido(true);
			return;
		}
		setMensagem(resposta.mensagem);
		recusar(resposta.campos);
	}
	async function guardarRascunho() {
		setOcupado(true);
		setMensagem("");
		const resposta = await salvar();
		setOcupado(false);
		setMensagem(
			resposta.ok ? "Rascunho salvo. Você pode voltar a este link depois." : resposta.mensagem,
		);
	}
	const aoEnviarDocumento = (documento: DocumentoEnviado) =>
		setFormulario({
			...formulario,
			documentos: [
				...formulario.documentos.filter(
					(atual) => atual.pessoa !== documento.pessoa || atual.tipo !== documento.tipo,
				),
				documento,
			],
		});
	return (
		<form
			ref={formRef}
			className="crm-public-card"
			onSubmit={(evento) => {
				evento.preventDefault();
				void enviar();
			}}
		>
			<Image src="/garcia-logo.png" alt="Garcia Negócios Imobiliários" width={160} height={48} />
			<h1>Ficha cadastral</h1>
			{formulario.contatoNome && (
				<p>
					Ficha de <strong>{formulario.contatoNome}</strong>
				</p>
			)}
			{formulario.papel === "fiador" && (
				<p>
					Ficha do <strong>fiador</strong>
					{formulario.locatarioNome && (
						<>
							{" "}
							de <strong>{formulario.locatarioNome}</strong>
						</>
					)}
					.
				</p>
			)}
			<p>
				Preencha seus dados e anexe os documentos pedidos. Os arquivos podem ser PDF, JPEG, PNG ou
				WebP, de até 10 MB cada. Você pode salvar um rascunho e voltar depois por este mesmo link,
				até{" "}
				{new Date(formulario.expiraEm).toLocaleDateString("pt-BR", {
					timeZone: "America/Sao_Paulo",
				})}
				.
			</p>
			<CamposPessoaFicha
				titulo="Seus dados"
				pessoa={dados}
				setPessoa={setDados}
				erros={erros}
				aoSair={(campo) => conferir("", dados, campo)}
				prefixo=""
			/>
			<DocumentosFicha
				token={token}
				pessoa="principal"
				casado={casado}
				enviados={formulario.documentos}
				aoEnviar={aoEnviarDocumento}
				erros={erros}
			/>
			{comConjuge && (
				<>
					<CamposPessoaFicha
						titulo="Dados do cônjuge ou companheiro(a)"
						pessoa={dados.conjuge ?? {}}
						setPessoa={(atualizar) =>
							setDados((atuais) => ({ ...atuais, conjuge: atualizar(atuais.conjuge ?? {}) }))
						}
						erros={erros}
						aoSair={(campo) => conferir("conjuge.", dados.conjuge ?? {}, campo)}
						prefixo="conjuge."
					/>
					<DocumentosFicha
						token={token}
						pessoa="conjuge"
						casado={false}
						enviados={formulario.documentos}
						aoEnviar={aoEnviarDocumento}
						erros={erros}
					/>
				</>
			)}
			<fieldset className="crm-ficha-grupo crm-termo">
				<legend>Termo</legend>
				{TERMOS_DA_FICHA[VERSAO_DO_TERMO].map((paragrafo) => (
					<p key={paragrafo}>{paragrafo}</p>
				))}
				<label>
					<input
						type="checkbox"
						aria-required="true"
						checked={aceito}
						aria-invalid={erros.termo ? true : undefined}
						aria-describedby={erros.termo ? "erro-termo" : undefined}
						onChange={(evento) => {
							setAceito(evento.target.checked);
							setErros((atuais) => ({ ...atuais, termo: "" }));
						}}
					/>
					Li e aceito o termo acima
				</label>
				{erros.termo && (
					<small id="erro-termo" role="alert">
						{erros.termo}
					</small>
				)}
			</fieldset>
			{mensagem && <p role="alert">{mensagem}</p>}
			<div className="crm-actions">
				<button
					type="button"
					className="crm-secondary"
					disabled={ocupado}
					onClick={guardarRascunho}
				>
					Salvar rascunho
				</button>
				<button className="crm-primary" disabled={ocupado}>
					Enviar cadastro
				</button>
			</div>
		</form>
	);
}
