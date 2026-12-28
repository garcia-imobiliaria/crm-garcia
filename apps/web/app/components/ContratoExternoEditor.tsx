"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
	AGREEMENT_SIGNING_CITY,
	agreementDocumentResponse,
	agreementWriteResponse,
	contactDetailResponse,
	contactSpouseResponse,
	errosDoContrato,
	SALE_FIELDS,
} from "@crm/shared";

import { enviarApi, enviarArquivo, ErroApi } from "@/lib/api-client";
import {
	dataBR,
	dataISO,
	mascaraData,
	moeda,
	pessoaDoContato,
	pessoaVazia,
	valorMoeda,
} from "@/lib/contrato";
import { useAvisoDeSaida } from "@/lib/saida";

import AvisoErroContrato from "./AvisoErroContrato";
import PessoaContrato from "./PessoaContrato";
import SeletorBusca from "./SeletorBusca";
import { mensagemDeErro } from "./tipos";

import type { AgreementDetail, AgreementKind, ContratoConferido, FormOptions } from "@crm/shared";

import type { PessoaForm } from "@/lib/contrato";

/** Participante de um contrato externo: só o contato. */
interface Parte {
	contato_id: string;
	nome: string;
	tipo_pessoa: "fisica" | "juridica";
}

const MODALIDADES: Record<AgreementKind, string> = {
	venda: "Venda",
	locacao: "Locação",
	temporada: "Temporada",
};
const CAMPOS_VENDA: Record<(typeof SALE_FIELDS)[number], string> = {
	falecidos: "Pessoas falecidas e CPF (espólio)",
	descricao_imovel: "Endereço e inteiro teor",
	sinal: "Sinal",
	comissao: "Comissão total",
	comissao_vendedores: "Comissão dos vendedores",
	distribuicao_sinal: "Divisão do sinal: nomes, percentuais e valores",
	contas: "Contas bancárias e Pix dos vendedores",
	saldo: "Saldo na escritura",
	distribuicao_saldo: "Divisão do saldo: nomes, percentuais e valores",
	prazo_posse: "Entrega da posse (dias)",
};
const VALORES_VENDA = ["sinal", "comissao", "comissao_vendedores", "saldo"];

/**
 * Contract data that is not generated from a Word model: an external contract (any modality; the
 * signed file is attached) or the sale for heirs (qualified parties and the model's fields, Word
 * and PDF generated). The property and the parties must exist in the registry.
 *
 * @param props - Component props.
 * @param props.modalidade - Modality of the contract.
 * @param props.externo - External contract, with an attached file.
 * @param props.opcoes - Properties and contacts to pick from.
 * @param props.inicial - Contract being edited; empty for a new one.
 *
 * @returns The rendered element.
 */
export default function ContratoExternoEditor({
	modalidade,
	externo,
	opcoes,
	inicial,
}: {
	modalidade: AgreementKind;
	externo: boolean;
	opcoes: FormOptions;
	inicial?: AgreementDetail;
}) {
	const router = useRouter();
	const dados = inicial?.dados;
	const venda = !externo;
	const [comAdministracao, setComAdministracao] = useState(
		inicial ? !!dados?.com_administracao : modalidade === "locacao",
	);
	const [titulo, setTitulo] = useState(dados?.titulo ?? ""),
		[imovelId, setImovelId] = useState(dados?.imovel_id ?? ""),
		[locadores, setLocadores] = useState<(Parte | PessoaForm)[]>(dados?.locadores ?? []),
		[locatarios, setLocatarios] = useState<(Parte | PessoaForm)[]>(dados?.locatarios ?? []),
		[aluguel, setAluguel] = useState(dados?.aluguel ?? ""),
		[inicio, setInicio] = useState(dados?.inicio ?? ""),
		[fim, setFim] = useState(
			dados?.financeiro?.finalizacao ?? (dados && "fim" in dados ? dados.fim : ""),
		),
		[vendaCampos, setVendaCampos] = useState<Record<string, string>>(
			dados && "venda" in dados ? dados.venda : {},
		),
		[datas, setDatas] = useState<Partial<Record<"inicio" | "fim" | "pagamento", string>>>({}),
		[arquivo, setArquivo] = useState<File | null>(null),
		[erro, setTextoErro] = useState(""),
		[existente, setExistente] = useState<ErroApi["contratoExistente"]>(),
		[registro, setRegistro] = useState(inicial && { id: inicial.id, versao: inicial.versao }),
		[salvo, setSalvo] = useState(false),
		[invalidos, setInvalidos] = useState<Record<string, string>>({}),
		// O que está gravado: um número errado que já estava lá continua aceito.
		[numerosGravados, setNumerosGravados] = useState<ContratoConferido | undefined>(dados),
		[busy, setBusy] = useState(false);
	// Comissão da venda: percentual e valor andam juntos; sem dados, 5% do preço.
	const valorInicial =
		dados?.financeiro?.comissao_valor ?? (dados && "venda" in dados ? dados.venda.comissao : "");
	const [percentual, setPercentual] = useState(
		dados?.financeiro?.comissao_percentual ??
			(valorInicial && Number(dados?.aluguel) > 0 ?
				String((Number(valorInicial) / Number(dados?.aluguel)) * 100)
			:	"5"),
	);
	const [comissao, setComissao] = useState(
		valorInicial || (Number(dados?.aluguel ?? 0) * 0.05).toFixed(2),
	);
	const [pagamento, setPagamento] = useState(dados?.financeiro?.pagamento ?? "");
	const [diaPagamento, setDiaPagamento] = useState(
		dados?.dia_pagamento ??
			Number(dados?.gestao?.vencimento?.slice(-2) ?? dados?.inicio.slice(-2) ?? 1),
	);
	const [conjugesBloqueados, setConjugesBloqueados] = useState<Record<string, string>>({});
	const setErro = (mensagemErro: string, contrato?: ErroApi["contratoExistente"]) => {
		setTextoErro(mensagemErro);
		setExistente(contrato);
	};
	// O id do contrato novo nasce no formulário: repetir o envio não cria outro.
	const idNovo = useRef<string>(undefined);
	// O que está na tela, para saber se há algo por salvar. A data ainda incompleta conta.
	const retrato = JSON.stringify([
		comAdministracao,
		titulo,
		imovelId,
		locadores,
		locatarios,
		aluguel,
		vendaCampos,
		percentual,
		comissao,
		diaPagamento,
		datas.inicio ?? dataBR(inicio),
		datas.fim ?? dataBR(fim),
		datas.pagamento ?? dataBR(pagamento),
	]);
	const [gravado, setGravado] = useState(retrato);
	const alterado = retrato !== gravado;
	useAvisoDeSaida((alterado || !!arquivo) && !salvo);
	const voltar = `/contratos?modalidade=${modalidade}${registro ? `&contrato=${registro.id}` : ""}`;
	const usados = new Set(
		[...locadores, ...locatarios]
			.flatMap((pessoa) => [
				pessoa.contato_id,
				"conjuge" in pessoa ? pessoa.conjuge?.contato_id : null,
				pessoa.contato_id ? conjugesBloqueados[pessoa.contato_id] : null,
			])
			.filter((contatoId): contatoId is string => !!contatoId),
	);
	const rotulos =
		modalidade === "venda" ? ["Vendedores", "Compradores"] : ["Proprietários", "Inquilinos"];
	async function adicionar(grupo: 0 | 1, id: string, indice?: number) {
		setErro("");
		try {
			const contato = await enviarApi(`/contatos/${id}`, contactDetailResponse, { method: "GET" });
			if (!contato) return;
			// Na venda, o cônjuge participa junto do vendedor ou comprador, nunca à parte.
			const vinculo =
				modalidade === "venda" ?
					await enviarApi(`/contatos/${id}/conjuges`, contactSpouseResponse, { method: "GET" })
				:	null;
			const parceiro = vinculo?.dados.conjuge_id;
			if (parceiro && usados.has(parceiro)) {
				setErro(
					"O cônjuge desta pessoa já participa do contrato. Selecione apenas um integrante do casal.",
				);
				return;
			}
			const pessoaConjuge =
				parceiro && venda ?
					await enviarApi(`/contatos/${parceiro}`, contactDetailResponse, { method: "GET" })
				:	null;
			if (parceiro) setConjugesBloqueados((atual) => ({ ...atual, [id]: parceiro }));
			const novo =
				venda ?
					{
						...pessoaDoContato(contato.dados),
						...(pessoaConjuge ? { conjuge: pessoaDoContato(pessoaConjuge.dados) } : {}),
					}
				:	{
						contato_id: id,
						nome: contato.dados.nome,
						tipo_pessoa: contato.dados.tipo_pessoa ?? "fisica",
					};
			(grupo === 0 ? setLocadores : setLocatarios)((atual) =>
				indice === undefined ?
					[...atual, novo]
				:	atual.map((pessoa, posicao) => (posicao === indice ? novo : pessoa)),
			);
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		}
	}
	async function gravar(dadosContrato: unknown): Promise<string> {
		const editar = (id: string, versao: number) =>
			enviarApi(`/contratos/${id}`, agreementWriteResponse, {
				method: "PUT",
				body: { dados: dadosContrato, versao },
			});
		let resposta;
		if (registro) resposta = await editar(registro.id, registro.versao);
		else {
			idNovo.current ??= crypto.randomUUID();
			resposta = await enviarApi("/contratos", agreementWriteResponse, {
				body: { id: idNovo.current, dados: dadosContrato },
			});
			// O envio anterior chegou a gravar: o que está na tela pode ter mudado desde então.
			if (resposta?.repetido) resposta = await editar(idNovo.current, 1);
		}
		if (!resposta) throw new Error("A API não devolveu o contrato salvo.");
		const { id, versao } = resposta.dados;
		// Se o arquivo não for, o contrato já existe: salvar de novo o edita.
		setRegistro({ id, versao });
		setNumerosGravados({ locadores, locatarios });
		setGravado(retrato);
		return id;
	}
	async function salvar() {
		if (Object.values(datas).some((valor) => valor && !dataISO(valor))) {
			setErro("Revise as datas: use uma data válida no padrão DD/MM/AAAA.");
			return;
		}
		if (!venda && !arquivo && !registro) {
			setErro("Selecione o arquivo do contrato.");
			return;
		}
		const erros = errosDoContrato({ locadores, locatarios }, numerosGravados);
		setInvalidos(erros);
		if (Object.keys(erros).length) {
			setErro(Object.values(erros).join(" "));
			window.scrollTo({ top: 0, behavior: "smooth" });
			return;
		}
		setErro("");
		setBusy(true);
		try {
			const corpo =
				venda ?
					{
						modalidade: "venda",
						titulo,
						imovel_id: imovelId,
						locadores,
						locatarios,
						aluguel,
						inicio,
						cidade_assinatura: AGREEMENT_SIGNING_CITY,
						venda: { ...vendaCampos, comissao },
						financeiro: {
							comissao_percentual: percentual,
							comissao_valor: comissao,
							pagamento,
							finalizacao: fim,
						},
					}
				:	{
						externo: true,
						com_administracao: modalidade === "locacao" && comAdministracao,
						...(modalidade === "venda" ?
							{
								financeiro: {
									comissao_percentual: percentual,
									comissao_valor: comissao,
									pagamento,
									finalizacao: fim,
								},
							}
						:	{ dia_pagamento: diaPagamento }),
						modalidade,
						titulo,
						imovel_id: imovelId,
						locadores,
						locatarios,
						aluguel,
						inicio,
						fim,
					};
			// Só falta o arquivo de uma tentativa anterior: o contrato já está gravado como na tela.
			const id = registro && arquivo && !alterado ? registro.id : await gravar(corpo);
			if (arquivo) {
				try {
					await enviarArquivo(`/contratos/${id}/documentos`, agreementDocumentResponse, arquivo);
				} catch (falha) {
					throw new Error(
						`Contrato salvo, mas o arquivo não foi enviado. ${mensagemDeErro(falha)}`,
						{ cause: falha },
					);
				}
				setArquivo(null);
			}
			// O botão segue desativado até a página trocar.
			setSalvo(true);
			router.push(`/contratos?modalidade=${modalidade}&contrato=${id}&salvo=1`);
			router.refresh();
		} catch (falha) {
			setInvalidos(falha instanceof ErroApi ? (falha.campos ?? {}) : {});
			setErro(
				mensagemDeErro(falha),
				falha instanceof ErroApi ? falha.contratoExistente : undefined,
			);
			window.scrollTo({ top: 0, behavior: "smooth" });
			setBusy(false);
		}
	}
	const campoData = (campo: "inicio" | "fim" | "pagamento", rotulo: string) => (
		<label key={campo} className="crm-field">
			{rotulo}
			<input
				placeholder="DD/MM/AAAA"
				inputMode="numeric"
				maxLength={10}
				value={
					datas[campo] ??
					dataBR(
						campo === "inicio" ? inicio
						: campo === "pagamento" ? pagamento
						: fim,
					)
				}
				onChange={(evento) => {
					const valor = mascaraData(evento.target.value);
					setDatas((atual) => ({ ...atual, [campo]: valor }));
					(campo === "inicio" ? setInicio
					: campo === "pagamento" ? setPagamento
					: setFim)(dataISO(valor));
				}}
			/>
		</label>
	);
	return (
		<>
			<Link href={voltar} className="crm-secondary">
				← Voltar aos contratos
			</Link>
			<h1 className="crm-page-heading">
				{inicial ? "Editar" : "Adicionar"} contrato {venda ? "de compra e venda" : "externo"} ·{" "}
				{MODALIDADES[modalidade]}
			</h1>
			<AvisoErroContrato erro={erro} existente={existente} />
			<div className="crm-contract-form crm-sale-form">
				<fieldset disabled={busy} className="crm-contract-fieldset">
					<legend className="sr-only">Dados do contrato</legend>
					{modalidade === "locacao" && (
						<label className="crm-check">
							<input
								type="checkbox"
								checked={comAdministracao}
								onChange={(evento) => setComAdministracao(evento.target.checked)}
							/>
							Com administração
						</label>
					)}
					<section className="crm-form-card">
						<header>
							<span>01</span>
							<h2>Identificação e imóvel</h2>
						</header>
						<div className="crm-form-grid">
							<label className="crm-field">
								Título
								<input
									value={titulo}
									maxLength={200}
									onChange={(evento) => setTitulo(evento.target.value)}
								/>
							</label>
							<SeletorBusca
								label="Imóvel"
								valor={imovelId}
								opcoes={opcoes.imoveis
									.filter((imovel) => !imovel.possui_contrato || imovel.id === imovelId)
									.map((imovel) => ({
										value: imovel.id,
										label: `${imovel.titulo ?? imovel.tipo_imovel} · ${imovel.codigo_referencia}`,
									}))}
								onChange={setImovelId}
							/>
						</div>
					</section>
					<section className="crm-form-card">
						<header>
							<span>02</span>
							<h2>Participantes</h2>
						</header>
						<p className="crm-muted">
							Selecione os contatos e confira seus dados. O cônjuge cadastrado será preenchido junto
							ao participante.
						</p>
						{([locadores, locatarios] as const).map((lista, posicaoGrupo) => (
							<div key={posicaoGrupo} className="crm-contract-group">
								<div className="crm-phone-heading">
									<h3>{rotulos[posicaoGrupo]}</h3>
									{venda && (
										<button
											type="button"
											className="crm-secondary"
											disabled={lista.length >= 10}
											onClick={() =>
												(posicaoGrupo === 0 ? setLocadores : setLocatarios)((atual) => [
													...atual,
													pessoaVazia(),
												])
											}
										>
											+ Adicionar {posicaoGrupo === 0 ? "vendedor" : "comprador"}
										</button>
									)}
								</div>
								{lista.map((pessoa, posicao) =>
									"conjuge" in pessoa ?
										<details key={posicao} className="crm-contract-person" open>
											<summary>
												{pessoa.nome ||
													`${posicaoGrupo === 0 ? "Vendedor" : "Comprador"} ${String(posicao + 1)}`}
											</summary>
											<PessoaContrato
												pessoa={pessoa}
												rotulo={posicaoGrupo === 0 ? "Vendedor" : "Comprador"}
												prefixo={`${posicaoGrupo === 0 ? "locadores" : "locatarios"}.${String(posicao)}`}
												invalidos={invalidos}
												contatos={opcoes.contatos}
												usados={usados}
												onChange={(novo) => {
													if (novo.contato_id && novo.contato_id !== pessoa.contato_id)
														void adicionar(posicaoGrupo === 0 ? 0 : 1, novo.contato_id, posicao);
													else
														(posicaoGrupo === 0 ? setLocadores : setLocatarios)((atual) =>
															atual.map((existente, posicaoExistente) =>
																posicaoExistente === posicao ? novo : existente,
															),
														);
												}}
											/>
											{pessoa.conjuge && (
												<>
													<h4>Cônjuge de {pessoa.nome}</h4>
													<PessoaContrato
														pessoa={pessoa.conjuge}
														rotulo="Cônjuge"
														prefixo={`${posicaoGrupo === 0 ? "locadores" : "locatarios"}.${String(posicao)}.conjuge`}
														invalidos={invalidos}
														contatos={opcoes.contatos}
														usados={usados}
														conjuge
														semEndereco
														onChange={(novo) =>
															(posicaoGrupo === 0 ? setLocadores : setLocatarios)((atual) =>
																atual.map((existente, posicaoExistente) =>
																	posicaoExistente === posicao ?
																		{ ...pessoa, conjuge: novo }
																	:	existente,
																),
															)
														}
													/>
												</>
											)}
											<button
												type="button"
												className="crm-text-button"
												onClick={() =>
													(posicaoGrupo === 0 ? setLocadores : setLocatarios)((atual) =>
														atual.filter((_, posicaoExistente) => posicaoExistente !== posicao),
													)
												}
											>
												Remover {pessoa.nome}
											</button>
										</details>
									:	<p key={pessoa.contato_id}>
											{pessoa.nome}{" "}
											<button
												type="button"
												className="crm-text-button"
												onClick={() =>
													(posicaoGrupo === 0 ? setLocadores : setLocatarios)((atual) =>
														atual.filter((_, posicaoExistente) => posicaoExistente !== posicao),
													)
												}
											>
												Remover {pessoa.nome}
											</button>
										</p>,
								)}
								{!venda && (
									<SeletorBusca
										label={`Adicionar ${rotulos[posicaoGrupo]?.toLowerCase() ?? ""}`}
										valor=""
										opcoes={opcoes.contatos
											.filter((contato) => !usados.has(contato.id))
											.map((contato) => ({ value: contato.id, label: contato.nome }))}
										onChange={(id) => void adicionar(posicaoGrupo === 0 ? 0 : 1, id)}
									/>
								)}
							</div>
						))}
					</section>
					<section className="crm-form-card">
						<header>
							<span>03</span>
							<h2>Valores e datas</h2>
						</header>
						<div className="crm-form-grid">
							<label className="crm-field">
								Valor
								<input
									inputMode="numeric"
									value={moeda(aluguel)}
									onChange={(evento) => {
										const valor = valorMoeda(evento.target.value);
										setAluguel(valor);
										setComissao(((Number(valor) * Number(percentual)) / 100).toFixed(2));
									}}
								/>
							</label>
							{modalidade === "venda" ?
								<>
									{campoData("inicio", "Data de fechamento")}
									{campoData("fim", "Data de finalização")}
									{campoData("pagamento", "Data de pagamento")}
									<label className="crm-field">
										Comissão (%)
										<input
											type="number"
											min="0"
											max="100"
											step="any"
											value={percentual}
											onChange={(evento) => {
												setPercentual(evento.target.value);
												setComissao(
													((Number(aluguel) * Number(evento.target.value)) / 100).toFixed(2),
												);
											}}
										/>
									</label>
									<label className="crm-field">
										Comissão (R$)
										<input
											inputMode="numeric"
											value={moeda(comissao)}
											onChange={(evento) => {
												const valor = valorMoeda(evento.target.value);
												setComissao(valor);
												setPercentual(
													Number(aluguel) > 0 ?
														String((Number(valor) / Number(aluguel)) * 100)
													:	"0",
												);
											}}
										/>
									</label>
								</>
							:	<>
									{campoData("inicio", "Data de início")}
									{campoData("fim", "Data de fim")}
									<label className="crm-field">
										Dia de pagamento
										<input
											type="number"
											min="1"
											max="31"
											step="1"
											value={diaPagamento || ""}
											onChange={(evento) => setDiaPagamento(Number(evento.target.value))}
										/>
									</label>
								</>
							}
						</div>
					</section>
					{venda && (
						<section className="crm-form-card">
							<header>
								<span>04</span>
								<h2>Dados da compra e venda de herdeiros</h2>
							</header>
							<div className="crm-form-grid">
								{SALE_FIELDS.filter((campo) => campo !== "comissao").map((campo) => (
									<label className="crm-field" key={campo}>
										{CAMPOS_VENDA[campo]}
										<textarea
											rows={2}
											value={
												VALORES_VENDA.includes(campo) ?
													moeda(vendaCampos[campo])
												:	(vendaCampos[campo] ?? "")
											}
											onChange={(evento) =>
												setVendaCampos((atual) => ({
													...atual,
													[campo]:
														VALORES_VENDA.includes(campo) ?
															valorMoeda(evento.target.value)
														:	evento.target.value,
												}))
											}
										/>
									</label>
								))}
							</div>
						</section>
					)}
					{!venda && (
						<section className="crm-form-card">
							<header>
								<span>04</span>
								<h2>Documento externo</h2>
							</header>
							<label className="crm-secondary crm-file-button">
								Selecionar contrato (PDF ou Word)
								<input
									type="file"
									accept=".pdf,.docx"
									onChange={(evento) => {
										const arquivoEscolhido = evento.target.files?.[0];
										if (
											arquivoEscolhido &&
											(arquivoEscolhido.size > 10485760 ||
												!/\.(docx|pdf)$/i.test(arquivoEscolhido.name))
										) {
											setErro("Selecione PDF ou Word de até 10 MB.");
											return;
										}
										setArquivo(arquivoEscolhido ?? null);
									}}
								/>
							</label>
							{arquivo && <p>{arquivo.name}</p>}
							{inicial && (
								<p className="crm-muted">Envie o arquivo atualizado ao salvar uma nova versão.</p>
							)}
						</section>
					)}
				</fieldset>
				<footer className="crm-form-save">
					<span>Os dados acima são obrigatórios.</span>
					<button className="crm-primary" disabled={busy} onClick={() => void salvar()}>
						{busy ? "Salvando…" : "Salvar contrato"}
					</button>
				</footer>
			</div>
		</>
	);
}
