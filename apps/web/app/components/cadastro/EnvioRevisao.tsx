"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { registrationLinkCreatedResponse, registrationReviewResponse } from "@crm/shared";

import { chamarApi } from "@/lib/api-client";

import { conflitosDaPessoa, corpoDeEscolhas } from "./conflitos";
import ConflitosRevisao from "./ConflitosRevisao";
import EscolhaDeContato from "./EscolhaDeContato";
import LinkCriado from "./LinkCriado";

import type { RegistrationSubmissionRecord } from "@crm/shared";

const TIPOS: Record<string, string> = {
	identidade: "Identidade ou CNH",
	residencia: "Comprovante de residência",
	renda_ir: "Imposto de renda",
	certidao_casamento: "Certidão de casamento",
};

/**
 * One envio of the review queue: the data, the documents, the contacts it may duplicate and the
 * approve and reject buttons. Management resolves duplicates and conflicting values here.
 *
 * @param props - Component props.
 * @param props.envio - The envio.
 * @param props.gestao - The user is an administrator or manager.
 *
 * @returns The rendered card.
 */
export default function EnvioRevisao({
	envio,
	gestao,
}: {
	envio: RegistrationSubmissionRecord;
	gestao: boolean;
}) {
	const router = useRouter();
	const [contatoId, setContatoId] = useState<string | undefined>(
		envio.link_contato ? undefined : envio.duplicados?.[0]?.id,
	);
	const [conjugeId, setConjugeId] = useState<string | undefined>(envio.duplicados_conjuge?.[0]?.id);
	const [campos, setCampos] = useState<Record<string, string>>({});
	const [escolhas, setEscolhas] = useState<Record<string, string>>({});
	const [erro, setErro] = useState("");
	const [ocupado, setOcupado] = useState(false);
	const [urlFiador, setUrlFiador] = useState("");
	const pendente = envio.status === "pendente";
	// A ficha pedida a um contato existente completa esse contato, e só a gestão aprova.
	const podeAprovar = gestao || !envio.link_contato_nome;
	// A retenção apaga os dados digitados 30 dias depois da revisão; o envio fica só como registro.
	const apagado = !pendente && !envio.dados.nome;
	const contatos = [...(envio.duplicados ?? []), ...(envio.semelhantes ?? [])];
	const contatosConjuge = [
		...(envio.duplicados_conjuge ?? []),
		...(envio.semelhantes_conjuge ?? []),
	];
	const conflitosPessoa = conflitosDaPessoa(
		campos,
		envio.dados,
		envio.link_contato ?? contatos.find((contato) => contato.id === contatoId),
		"",
	);
	const conflitosConjuge = conflitosDaPessoa(
		campos,
		envio.dados.conjuge ?? {},
		contatosConjuge.find((contato) => contato.id === conjugeId),
		"conjuge.",
	);
	const escolher = (campo: string, valor: string) => setEscolhas({ ...escolhas, [campo]: valor });
	const escolhasDe = (conflitos: { campo: string }[], prefixo: string) =>
		Object.fromEntries(
			conflitos.flatMap(({ campo }) => {
				const chave = `${prefixo}${campo}`;
				return Object.hasOwn(escolhas, chave) ? [[campo, escolhas[chave]]] : [];
			}),
		);
	async function revisar(acao: "aprovar" | "rejeitar") {
		if (acao === "rejeitar" && !window.confirm("Rejeitar este envio?")) return;
		setOcupado(true);
		setErro("");
		const resposta = await chamarApi(
			`/cadastro/envios/${envio.id}/revisao`,
			registrationReviewResponse,
			{
				body: {
					acao,
					...(contatoId ? { contato_id: contatoId } : {}),
					...(conjugeId ? { conjuge_contato_id: conjugeId } : {}),
					dados_principal: corpoDeEscolhas(escolhasDe(conflitosPessoa, "")),
					dados_conjuge: corpoDeEscolhas(escolhasDe(conflitosConjuge, "conjuge.")),
				},
			},
		);
		setOcupado(false);
		if (resposta.ok) {
			router.refresh();
			return;
		}
		setErro(resposta.mensagem);
		setCampos(resposta.status === 409 ? (resposta.campos ?? {}) : {});
	}
	async function criarLinkFiador() {
		const resposta = await chamarApi("/cadastro/links", registrationLinkCreatedResponse, {
			body: { papel: "fiador", locatario_envio_id: envio.id },
		});
		if (resposta.ok) setUrlFiador(resposta.dados.dados.url);
		else setErro(resposta.mensagem);
	}
	return (
		<article className="crm-ficha-grupo">
			<h3 className="text-lg font-semibold">
				{envio.dados.nome ?? "Envio sem dados"} ({envio.papel === "fiador" ? "fiador" : "locatário"}
				)
			</h3>
			<p>
				{envio.status === "pendente" ?
					"Aguardando revisão"
				: envio.status === "aprovado" ?
					"Aprovado"
				:	"Rejeitado"}
				{" · enviado em "}
				{new Date(envio.enviado_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
				{envio.locatario_nome && ` · locatário: ${envio.locatario_nome}`}
			</p>
			<p>
				{envio.termo_versao ?
					`Termo aceito no envio (versão ${envio.termo_versao})`
				:	"Enviada sem termo, antes de ele existir"}
			</p>
			{envio.link_contato && (
				<p>
					Completa o contato{" "}
					<Link className="underline" href={`/contatos/${envio.link_contato.id}`}>
						{envio.link_contato.nome}
					</Link>
				</p>
			)}
			{pendente && !podeAprovar && <p>A gestão aprova a ficha de um contato existente.</p>}
			{apagado ?
				<p>Dados apagados após 30 dias.</p>
			:	<>
					<dl>
						{(
							[
								["CPF", envio.dados.cpf],
								["CNPJ", envio.dados.cnpj],
								["Telefone", envio.dados.telefone],
								["E-mail", envio.dados.email],
								["Estado civil", envio.dados.estado_civil],
								["Profissão", envio.dados.profissao],
							] as const
						).map(([rotulo, valor]) =>
							valor ?
								<div key={rotulo}>
									<dt>{rotulo}</dt>
									<dd>{valor}</dd>
								</div>
							:	null,
						)}
					</dl>
					{envio.dados.conjuge?.nome && <p>Cônjuge: {envio.dados.conjuge.nome}</p>}
				</>
			}
			<ul>
				{envio.documentos.map((documento) => (
					<li key={documento.id}>
						<a
							href={`/api/cadastro/envios/${envio.id}/documentos/${documento.id}?visualizar=1`}
							target="_blank"
							rel="noreferrer"
						>
							{TIPOS[documento.tipo]}
							{documento.pessoa === "conjuge" ? " (cônjuge)" : ""}: {documento.nome}
						</a>
					</li>
				))}
			</ul>
			{pendente && gestao && (
				<>
					{!envio.link_contato && (
						<EscolhaDeContato
							titulo="Pessoa"
							duplicados={envio.duplicados ?? []}
							semelhantes={envio.semelhantes ?? []}
							escolhido={contatoId}
							escolher={setContatoId}
						/>
					)}
					<EscolhaDeContato
						titulo="Cônjuge"
						duplicados={envio.duplicados_conjuge ?? []}
						semelhantes={envio.semelhantes_conjuge ?? []}
						escolhido={conjugeId}
						escolher={setConjugeId}
					/>
					<ConflitosRevisao
						titulo="Pessoa"
						conflitos={conflitosPessoa}
						escolhas={escolhas}
						escolher={escolher}
					/>
					<ConflitosRevisao
						titulo="Cônjuge"
						conflitos={conflitosConjuge.map((conflito) => ({
							...conflito,
							campo: `conjuge.${conflito.campo}`,
						}))}
						escolhas={escolhas}
						escolher={escolher}
					/>
				</>
			)}
			{pendente && (
				<div className="crm-actions">
					{podeAprovar && (
						<button className="crm-primary" disabled={ocupado} onClick={() => revisar("aprovar")}>
							Aprovar
						</button>
					)}
					<button className="crm-secondary" disabled={ocupado} onClick={() => revisar("rejeitar")}>
						Rejeitar
					</button>
				</div>
			)}
			{!apagado && envio.papel === "locatario" && envio.modalidade === "fiador" && (
				<button type="button" className="crm-secondary" onClick={criarLinkFiador}>
					Criar link do fiador
				</button>
			)}
			{urlFiador && <LinkCriado url={urlFiador} />}
			{erro && <p role="alert">{erro}</p>}
		</article>
	);
}
