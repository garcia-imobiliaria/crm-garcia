"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
	acknowledgement,
	agreementDetailResponse,
	contactDetailResponse,
	contactSpouseResponse,
	propertyDetailResponse,
} from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { dataBR, hoje, moeda } from "@/lib/contrato";
import {
	arquivoDeOutraVersao,
	diasRestantes,
	pagamentoNoMes,
	previstoNoMes,
	resumoMensal,
	valorAdministracao,
} from "@/lib/contratos-painel";

import DocumentosContrato from "./DocumentosContrato";
import LocalizacaoImovel from "./LocalizacaoImovel";
import { mensagemDeErro } from "./tipos";

import type { AgreementDetail, AgreementKind, AgreementListItem, PropertyFile } from "@crm/shared";

/**
 * O que dizer depois de salvar: a versão nova nasce sem arquivo, e o anexado fica na anterior.
 *
 * @param contrato - Contrato salvo.
 *
 * @returns O aviso.
 */
function avisoDeSalvo(contrato: AgreementDetail): string {
	const anterior = arquivoDeOutraVersao(contrato);
	return anterior ?
			`Contrato salvo. O arquivo anexado continua na versão ${String(anterior.versao)}.`
		:	"Contrato salvo.";
}

/**
 * Selects contracts in place, keeping the list and monthly projection visible.
 *
 * @param props - Component props.
 * @param props.dados - Contracts of the modality.
 * @param props.modalidade - Modality shown.
 * @param props.gestor - Management: sees downloads and documents.
 * @param props.salvo - The contract selected by the URL was just saved.
 * @param props.inicial - Contract selected by the URL.
 * @param props.imovelInicial - Property of the selected contract.
 * @param props.conjugesIniciais - Spouse name by contact id (external contracts).
 * @param props.paresIniciais - Spouse contact id by contact id.
 *
 * @returns The rendered element.
 */
export default function ContratosPainel({
	dados,
	modalidade,
	gestor,
	salvo = false,
	inicial,
	imovelInicial,
	conjugesIniciais = {},
	paresIniciais = {},
}: {
	dados: AgreementListItem[];
	modalidade: AgreementKind;
	gestor: boolean;
	salvo?: boolean;
	inicial?: AgreementDetail;
	imovelInicial?: PropertyFile;
	conjugesIniciais?: Record<string, string>;
	paresIniciais?: Record<string, string>;
}) {
	const router = useRouter();
	const [mes, setMes] = useState(() => hoje().slice(0, 7)),
		[ordem, setOrdem] = useState("fim"),
		[todos, setTodos] = useState(false),
		[selecionado, setSelecionado] = useState(inicial?.id ?? ""),
		[detalhe, setDetalhe] = useState<AgreementDetail | null>(inicial ?? null),
		[imovel, setImovel] = useState<PropertyFile | null>(imovelInicial ?? null),
		[aviso, setAviso] = useState(() => (salvo && inicial ? avisoDeSalvo(inicial) : "")),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	const [conjuges, setConjuges] = useState<Record<string, string>>(conjugesIniciais);
	const [pares, setPares] = useState<Record<string, string>>(paresIniciais);
	const seq = useRef(0);
	const referencia = hoje();
	const lista = dados
		.filter(
			(contrato) =>
				contrato.id === selecionado ||
				todos ||
				modalidade !== "locacao" ||
				previstoNoMes(contrato, mes),
		)
		.sort((primeiro, segundo) =>
			ordem === "valor" ? Number(segundo.valor) - Number(primeiro.valor)
			: ordem === "endereco" ?
				(primeiro.imovel?.endereco ?? primeiro.titulo).localeCompare(
					segundo.imovel?.endereco ?? segundo.titulo,
					"pt-BR",
				)
			:	(ordem === "fim_desc" ? -1 : 1) *
				(primeiro.fim || "9999").localeCompare(segundo.fim || "9999"),
		);
	const ocultos = dados.length - lista.length;
	const total = resumoMensal(dados, mes);
	const atual = dados.find((contrato) => contrato.id === selecionado);
	async function selecionar(contrato: AgreementListItem) {
		const pedido = ++seq.current;
		setSelecionado(contrato.id);
		setDetalhe(null);
		setImovel(null);
		setConjuges({});
		setPares({});
		setErro("");
		setAviso("");
		setBusy(true);
		try {
			const resposta = await enviarApi(`/contratos/${contrato.id}`, agreementDetailResponse, {
				method: "GET",
			});
			if (!resposta || pedido !== seq.current) return;
			const propriedade = await enviarApi(
				`/imoveis/${resposta.dados.imovel_id}`,
				propertyDetailResponse,
				{
					method: "GET",
				},
			);
			const spouses: Record<string, string> = {};
			const paresNovos: Record<string, string> = {};
			if (resposta.dados.dados.externo) {
				await Promise.all(
					[...resposta.dados.dados.locadores, ...resposta.dados.dados.locatarios].map(
						async (parte) => {
							if (!parte.contato_id) return;
							const vinculo = await enviarApi(
								`/contatos/${parte.contato_id}/conjuges`,
								contactSpouseResponse,
								{
									method: "GET",
								},
							);
							if (vinculo?.dados.conjuge_id) {
								paresNovos[parte.contato_id] = vinculo.dados.conjuge_id;
								const pessoa = await enviarApi(
									`/contatos/${vinculo.dados.conjuge_id}`,
									contactDetailResponse,
									{ method: "GET" },
								);
								if (pessoa) spouses[parte.contato_id] = pessoa.dados.nome;
							} else if (vinculo?.dados.sem_acesso) spouses[parte.contato_id] = "Acesso restrito";
						},
					),
				);
			}
			if (pedido !== seq.current) return;
			setConjuges(spouses);
			setPares(paresNovos);
			setDetalhe(resposta.dados);
			setImovel(propriedade?.dados ?? null);
		} catch (falha) {
			if (pedido === seq.current) setErro(mensagemDeErro(falha));
		} finally {
			if (pedido === seq.current) setBusy(false);
		}
	}
	async function excluir() {
		if (
			!atual ||
			!window.confirm(
				`Excluir “${atual.titulo}”? As versões e anexos serão preservados no histórico interno.`,
			)
		)
			return;
		setBusy(true);
		try {
			await enviarApi(`/contratos/${atual.id}?versao=${atual.versao}`, acknowledgement, {
				method: "DELETE",
			});
			seq.current++;
			setDetalhe(null);
			setSelecionado("");
			router.refresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			{erro && (
				<p role="alert" className="crm-error-banner">
					{erro}
				</p>
			)}
			{aviso && (
				<p role="status" className="crm-notice">
					{aviso}
				</p>
			)}
			<div className="crm-agreements-toolbar">
				<label>
					Mês de referência{" "}
					<input type="month" value={mes} onChange={(evento) => setMes(evento.target.value)} />
				</label>
				<label>
					Ordenar por{" "}
					<select value={ordem} onChange={(evento) => setOrdem(evento.target.value)}>
						<option value="fim">Término mais próximo</option>
						<option value="fim_desc">Término mais distante</option>
						<option value="valor">Maior valor</option>
						<option value="endereco">Endereço</option>
					</select>
				</label>
				{modalidade === "locacao" && (
					<label className="crm-private-switch">
						<input
							type="checkbox"
							checked={todos}
							onChange={(evento) => setTodos(evento.target.checked)}
						/>{" "}
						Visualizar fora do mês
					</label>
				)}
			</div>
			<div className="crm-agreements-split">
				<aside aria-label="Lista de contratos" className="crm-agreements-list">
					<div className="crm-agreements-items">
						{lista.map((contrato) => {
							const dias =
								contrato.fim ?
									Math.ceil((Date.parse(contrato.fim) - Date.parse(referencia)) / 86400000)
								:	null;
							return (
								<button
									type="button"
									className={`crm-agreement-card ${selecionado === contrato.id ? "is-selected" : ""}`}
									key={contrato.id}
									aria-pressed={selecionado === contrato.id}
									onClick={() => void selecionar(contrato)}
								>
									<span className="crm-agreement-thumb">
										{contrato.imovel?.foto ?
											<Image
												src={contrato.imovel.foto}
												alt=""
												width={140}
												height={105}
												unoptimized
											/>
										:	<span className="crm-agreement-no-photo">Sem foto</span>}
										<small>{contrato.gestao?.uso || "Uso não informado"}</small>
									</span>
									<span className="crm-agreement-summary">
										<strong>{contrato.imovel?.endereco || contrato.titulo}</strong>
										<span>{contrato.locatarios.join(", ") || "Participante não informado"}</span>
										<b>{moeda(contrato.valor)}</b>
										{contrato.proprio && <small>Próprio</small>}
										{modalidade !== "venda" && (
											<small>
												{dias === null ?
													"Sem término informado"
												: dias < 0 ?
													"Prazo encerrado"
												:	`${String(dias)} dias para o término`}
											</small>
										)}
										{modalidade !== "venda" && dias !== null && dias >= 0 && dias <= 45 && (
											<span
												className="crm-agreement-alert"
												title="Contrato termina em até 45 dias"
												aria-label="Contrato próximo do término"
											>
												<svg
													width="14"
													height="14"
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													aria-hidden="true"
												>
													<path d="M6 8a6 6 0 0 1 12 0v7l2 3H4l2-3V8m4 13h4" />
												</svg>{" "}
												<span>Vence em {dias} dias</span>
											</span>
										)}
									</span>
								</button>
							);
						})}
						{!lista.length && <p className="crm-empty">Nenhum contrato neste período.</p>}
						{ocultos > 0 && (
							<div className="crm-agreements-hidden">
								<p>
									{ocultos === 1 ?
										"1 contrato fora deste mês."
									:	`${String(ocultos)} contratos fora deste mês.`}
								</p>
								<button type="button" className="crm-text-button" onClick={() => setTodos(true)}>
									Mostrar todos
								</button>
							</div>
						)}
					</div>
					{modalidade === "locacao" && (
						<footer className="crm-agreement-totals">
							<span>{total.quantidade} contratos · previsão do mês</span>
							<strong className="crm-agreement-rent-total">
								Aluguel: {moeda(String(total.aluguel))}
							</strong>
							<span>Administração: {moeda(String(total.administracao))}</span>
							<span>Próprio: {moeda(String(total.proprio))}</span>
							<strong>Total: {moeda(String(total.total))}</strong>
						</footer>
					)}
				</aside>
				<div className="crm-agreement-detail" aria-live="polite" aria-busy={busy}>
					{busy ?
						<p className="crm-empty">Carregando contrato…</p>
					: detalhe && atual ?
						<>
							<header className="crm-agreement-hero">
								{atual.imovel?.foto && (
									<Image
										src={atual.imovel.foto}
										width={360}
										height={200}
										alt="Foto principal do imóvel"
										unoptimized
									/>
								)}
								<div>
									<h2>{detalhe.titulo}</h2>
									<p>{atual.imovel?.endereco}</p>
								</div>
								<div className="crm-agreement-detail-actions crm-contract-row-actions">
									<Link
										className="crm-contract-edit"
										href={`/contratos/${detalhe.id}`}
										aria-label={`Editar ${detalhe.titulo}`}
									>
										Editar ✎
									</Link>
									{gestor && (
										<button
											className="crm-contract-delete"
											onClick={() => void excluir()}
											aria-label={`Excluir ${detalhe.titulo}`}
										>
											Excluir 🗑
										</button>
									)}
								</div>
							</header>
							<section className="crm-sheet">
								<h2>Valores e pagamento</h2>
								<dl className="crm-agreement-facts">
									<div>
										<dt>{modalidade === "venda" ? "Valor do contrato" : "Aluguel mensal"}</dt>
										<dd>{moeda(detalhe.dados.aluguel)}</dd>
									</div>
									<div>
										<dt>{modalidade === "venda" ? "Comissão" : "Administração"}</dt>
										<dd>
											{modalidade === "venda" ?
												detalhe.dados.financeiro ?
													`${detalhe.dados.financeiro.comissao_percentual}% · ${moeda(detalhe.dados.financeiro.comissao_valor)}`
												: "venda" in detalhe.dados ?
													moeda(detalhe.dados.venda.comissao)
												:	`5% · ${moeda(String(Number(atual.valor) * 0.05))}`
											: atual.proprio ?
												"Próprio · sem taxa de administração"
											: atual.gestao?.administracao_percentual !== undefined ?
												`${atual.gestao.administracao_percentual}% · ${moeda(String(valorAdministracao(atual)))}`
											: atual.gestao?.administracao_valor ?
												moeda(atual.gestao.administracao_valor)
											:	"Não informada"}
										</dd>
									</div>
									<div>
										<dt>{modalidade === "venda" ? "Data de pagamento" : "Dia de pagamento"}</dt>
										<dd>
											{dataBR(
												modalidade === "venda" ?
													detalhe.dados.financeiro?.pagamento || atual.gestao?.vencimento
												:	pagamentoNoMes(
														atual.gestao?.dia_pagamento ??
															Number(atual.gestao?.vencimento?.slice(8, 10)),
														referencia.slice(0, 7),
													),
											) || "Não informada"}
										</dd>
									</div>
								</dl>
							</section>
							<section className="crm-sheet">
								<h2>Vigência</h2>
								<dl className="crm-agreement-facts">
									<div>
										<dt>{modalidade === "venda" ? "Data de fechamento" : "Início"}</dt>
										<dd>{dataBR(atual.inicio)}</dd>
									</div>
									<div>
										<dt>{modalidade === "venda" ? "Data de finalização" : "Fim"}</dt>
										<dd>{dataBR(atual.fim) || "Não informado"}</dd>
									</div>
									{modalidade !== "venda" && (
										<div>
											<dt>Dias restantes</dt>
											<dd>
												{diasRestantes(atual.fim, referencia) === null ?
													"Não informado"
												:	`${String(diasRestantes(atual.fim, referencia))} dias`}
											</dd>
										</div>
									)}
								</dl>
							</section>
							<section className="crm-sheet">
								<h2>Partes</h2>
								<div className="crm-agreement-minicards">
									{(
										[
											[
												modalidade === "venda" ? "Vendedores" : "Proprietários",
												detalhe.dados.locadores,
											],
											[
												modalidade === "venda" ? "Compradores" : "Inquilinos",
												detalhe.dados.locatarios,
											],
											["Fiadores", "fiadores" in detalhe.dados ? detalhe.dados.fiadores : []],
										] as const
									)
										.filter(([nome]) => modalidade !== "venda" || nome !== "Fiadores")
										.map(([nome, pessoas]) => (
											<article key={nome}>
												<h3>{nome}</h3>
												{pessoas.length ?
													pessoas
														.filter((pessoa, posicao, lista) => {
															if (
																modalidade !== "venda" ||
																nome !== "Vendedores" ||
																!pessoa.contato_id
															)
																return true;
															return !lista
																.slice(0, posicao)
																.some(
																	(anterior) =>
																		("conjuge" in anterior &&
																			anterior.conjuge?.contato_id === pessoa.contato_id) ||
																		(anterior.contato_id &&
																			pares[anterior.contato_id] === pessoa.contato_id),
																);
														})
														.map((pessoa, posicao) => (
															<div key={pessoa.contato_id ?? posicao}>
																<strong>{pessoa.nome}</strong>
																{"conjuge" in pessoa && pessoa.conjuge ?
																	<p>Cônjuge: {pessoa.conjuge.nome}</p>
																: pessoa.contato_id && conjuges[pessoa.contato_id] ?
																	<p>Cônjuge: {conjuges[pessoa.contato_id]}</p>
																:	null}
															</div>
														))
												:	<p>
														{nome === "Fiadores" ?
															"garantia" in detalhe.dados ?
																{
																	caucao: "Caução",
																	seguro: "Seguro-fiança",
																	fiador: "Fiador não informado",
																}[detalhe.dados.garantia]
															:	atual.gestao?.garantia || "Garantia não informada"
														:	"Não informado"}
													</p>
												}
											</article>
										))}
								</div>
							</section>
							<section className="crm-sheet">
								<h2>Documentos</h2>
								<DocumentosContrato
									key={detalhe.id}
									contrato={detalhe}
									gestor={gestor}
									onChange={(novo) => {
										setDetalhe(novo);
										router.refresh();
									}}
								/>
								<div className="crm-agreement-minicards">
									{modalidade === "venda" &&
										imovel?.acesso_documentos &&
										imovel.documentos
											?.filter(
												(documento) => documento.tipo !== "contrato" || imovel.pode_baixar_contrato,
											)
											.map((documentoDoImovel) => (
												<article key={documentoDoImovel.id}>
													<h3>{documentoDoImovel.tipo.replaceAll("_", " ")}</h3>
													<p>{documentoDoImovel.nome}</p>
													<a href={`/api/documentos/${documentoDoImovel.id}`} download>
														Baixar documento
													</a>
												</article>
											))}
								</div>
							</section>
							{modalidade !== "venda" && (
								<section className="crm-sheet">
									<h2>Seguros</h2>
									{atual.gestao?.seguros?.length ?
										atual.gestao.seguros.map((seguro, posicao) => (
											<article key={posicao}>
												<h3>{seguro.tipo}</h3>
												<p>
													Início: {dataBR(seguro.inicio) || "Não informado"} · Fim:{" "}
													{dataBR(seguro.fim) || "Não informado"}
												</p>
												<p>Apólice: {seguro.apolice || "Não informada"}</p>
												<p>
													Total: {seguro.valor ? moeda(seguro.valor) : "Não informado"} · Mensal:{" "}
													{seguro.mensal ? moeda(seguro.mensal) : "Não informado"}
												</p>
											</article>
										))
									:	<p>Seguro-fiança e seguro incêndio: dados não informados.</p>}
								</section>
							)}
							{imovel && (
								<section className="crm-sheet">
									<h2>Localização</h2>
									<LocalizacaoImovel imovel={imovel} />
								</section>
							)}
							<section className="crm-sheet">
								<h2>Histórico</h2>
								{detalhe.versoes.map((registro) => (
									<p key={registro.versao}>
										{gestor && !registro.externo ?
											<Link
												target="_blank"
												href={`/contratos/${detalhe.id}/visualizar?versao=${registro.versao}`}
											>
												Sistema · versão {registro.versao} ·{" "}
												{new Date(registro.criado_em).toLocaleDateString("pt-BR")}
											</Link>
										:	<>
												Versão {registro.versao} · {registro.externo ? "Externo" : "Sistema"} ·{" "}
												{new Date(registro.criado_em).toLocaleDateString("pt-BR")}
											</>
										}
									</p>
								))}
								{gestor &&
									detalhe.documentos.map((anexo) => (
										<p key={anexo.id}>
											<Link
												target="_blank"
												href={`/contratos/${detalhe.id}/visualizar?documento=${anexo.id}`}
											>
												{anexo.nome} · {new Date(anexo.criado_em).toLocaleDateString("pt-BR")}
											</Link>
										</p>
									))}
							</section>
						</>
					:	<p className="crm-empty">Nenhum contrato selecionado</p>}
				</div>
			</div>
		</>
	);
}
