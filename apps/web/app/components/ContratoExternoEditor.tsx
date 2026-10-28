"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
	SALE_FIELDS,
	agreementFileResponse,
	agreementWriteResponse,
	contactDetailResponse,
	contactSpouseResponse,
	type AgreementDetail,
	type AgreementKind,
	type FormOptions,
} from "@crm/shared";
import { enviarApi, enviarArquivo } from "@/lib/api-client";
import {
	dataBR,
	dataISO,
	mascaraData,
	moeda,
	pessoaDoContato,
	pessoaVazia,
	valorMoeda,
	type PessoaForm,
} from "@/lib/contrato";
import PessoaContrato from "./PessoaContrato";
import SeletorBusca from "./SeletorBusca";
import { mensagemDeErro } from "./tipos";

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
		[datas, setDatas] = useState<Record<string, string>>({}),
		[arquivo, setArquivo] = useState<File | null>(null),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	const valorInicial =
		dados?.financeiro?.comissao_valor ?? (dados && "venda" in dados ? dados.venda.comissao : "");
	const [percentual, setPercentual] = useState(
		dados?.financeiro?.comissao_percentual ??
			(valorInicial && Number(dados?.aluguel) > 0
				? String((Number(valorInicial) / Number(dados?.aluguel)) * 100)
				: "5"),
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
	const voltar = `/contratos?modalidade=${modalidade}${inicial ? `&contrato=${inicial.id}` : ""}`;
	const usados = new Set(
		[...locadores, ...locatarios]
			.flatMap((p) => [
				p.contato_id,
				"conjuge" in p ? p.conjuge?.contato_id : null,
				p.contato_id ? conjugesBloqueados[p.contato_id] : null,
			])
			.filter((x): x is string => !!x),
	);
	const rotulos =
		modalidade === "venda" ? ["Vendedores", "Compradores"] : ["Proprietários", "Inquilinos"];
	async function adicionar(grupo: 0 | 1, id: string, indice?: number) {
		setErro("");
		try {
			const c = await enviarApi(`/contatos/${id}`, contactDetailResponse, { method: "GET" });
			if (!c) return;
			const vinculo =
				modalidade === "venda"
					? await enviarApi(`/contatos/${id}/conjuges`, contactSpouseResponse, { method: "GET" })
					: null;
			const parceiro = vinculo?.dados.conjuge_id;
			if (parceiro && usados.has(parceiro)) {
				setErro(
					"O cônjuge desta pessoa já participa do contrato. Selecione apenas um integrante do casal.",
				);
				return;
			}
			const pessoaConjuge =
				parceiro && venda
					? await enviarApi(`/contatos/${parceiro}`, contactDetailResponse, { method: "GET" })
					: null;
			if (parceiro) setConjugesBloqueados((a) => ({ ...a, [id]: parceiro }));
			const novo = venda
				? {
						...pessoaDoContato(c.dados),
						...(pessoaConjuge ? { conjuge: pessoaDoContato(pessoaConjuge.dados) } : {}),
					}
				: { contato_id: id, nome: c.dados.nome, tipo_pessoa: c.dados.tipo_pessoa ?? "fisica" };
			(grupo === 0 ? setLocadores : setLocatarios)((a) =>
				indice === undefined ? [...a, novo] : a.map((p, i) => (i === indice ? novo : p)),
			);
		} catch (e) {
			setErro(mensagemDeErro(e));
		}
	}
	async function salvar() {
		if (Object.values(datas).some((v) => v && !dataISO(v))) {
			setErro("Revise as datas: use uma data válida no padrão DD/MM/AAAA.");
			return;
		}

		if (!venda && !arquivo && !inicial) {
			setErro("Selecione o arquivo do contrato.");
			return;
		}
		setErro("");
		setBusy(true);
		try {
			const corpo = venda
				? {
						modalidade: "venda",
						titulo,
						imovel_id: imovelId,
						locadores,
						locatarios,
						aluguel,
						inicio,
						cidade_assinatura: "João Pessoa",
						venda: { ...vendaCampos, comissao },
						financeiro: {
							comissao_percentual: percentual,
							comissao_valor: comissao,
							pagamento,
							finalizacao: fim,
						},
					}
				: {
						externo: true,
						com_administracao: modalidade === "locacao" && comAdministracao,
						...(modalidade === "venda"
							? {
									financeiro: {
										comissao_percentual: percentual,
										comissao_valor: comissao,
										pagamento,
										finalizacao: fim,
									},
								}
							: { dia_pagamento: diaPagamento }),
						modalidade,
						titulo,
						imovel_id: imovelId,
						locadores,
						locatarios,
						aluguel,
						inicio,
						fim,
					};
			const r = await enviarApi(
				inicial ? `/contratos/${inicial.id}` : "/contratos",
				agreementWriteResponse,
				{ method: inicial ? "PUT" : "POST", body: { dados: corpo, versao: inicial?.versao } },
			);
			if (!r) return;
			if (arquivo)
				await enviarArquivo(`/contratos/${r.dados.id}/documentos`, agreementFileResponse, arquivo);
			router.push(voltar);
			router.refresh();
		} catch (e) {
			setErro(mensagemDeErro(e));
			window.scrollTo({ top: 0, behavior: "smooth" });
		} finally {
			setBusy(false);
		}
	}
	const campoData = (k: "inicio" | "fim" | "pagamento", n: string) => (
		<label key={k} className="crm-field">
			{n}
			<input
				placeholder="DD/MM/AAAA"
				inputMode="numeric"
				maxLength={10}
				value={datas[k] ?? dataBR(k === "inicio" ? inicio : k === "pagamento" ? pagamento : fim)}
				onChange={(e) => {
					const v = mascaraData(e.target.value);
					setDatas((a) => ({ ...a, [k]: v }));
					(k === "inicio" ? setInicio : k === "pagamento" ? setPagamento : setFim)(dataISO(v));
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
			{erro && (
				<p role="alert" className="crm-error-banner">
					{erro}
				</p>
			)}
			<div className="crm-contract-form crm-sale-form">
				<fieldset disabled={busy} className="crm-contract-fieldset">
					<legend className="sr-only">Dados do contrato</legend>
					{modalidade === "locacao" && (
						<label className="crm-check">
							<input
								type="checkbox"
								checked={comAdministracao}
								onChange={(e) => setComAdministracao(e.target.checked)}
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
								<input value={titulo} maxLength={200} onChange={(e) => setTitulo(e.target.value)} />
							</label>
							<SeletorBusca
								label="Imóvel"
								valor={imovelId}
								opcoes={opcoes.imoveis
									.filter((i) => !i.possui_contrato || i.id === imovelId)
									.map((i) => ({
										value: i.id,
										label: `${i.titulo ?? i.tipo_imovel} · ${i.codigo_referencia}`,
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
						{([locadores, locatarios] as const).map((lista, g) => (
							<div key={g} className="crm-contract-group">
								<div className="crm-phone-heading">
									<h3>{rotulos[g]}</h3>
									{venda && (
										<button
											type="button"
											className="crm-secondary"
											disabled={lista.length >= 10}
											onClick={() =>
												(g === 0 ? setLocadores : setLocatarios)((a) => [...a, pessoaVazia()])
											}
										>
											+ Adicionar {g === 0 ? "vendedor" : "comprador"}
										</button>
									)}
								</div>
								{lista.map((p, i) =>
									"conjuge" in p ? (
										<details key={i} className="crm-contract-person" open>
											<summary>
												{p.nome || `${g === 0 ? "Vendedor" : "Comprador"} ${String(i + 1)}`}
											</summary>
											<PessoaContrato
												pessoa={p}
												rotulo={g === 0 ? "Vendedor" : "Comprador"}
												prefixo={`${g === 0 ? "locadores" : "locatarios"}.${String(i)}`}
												invalidos={{}}
												contatos={opcoes.contatos}
												usados={usados}
												onChange={(novo) => {
													if (novo.contato_id && novo.contato_id !== p.contato_id)
														void adicionar(g === 0 ? 0 : 1, novo.contato_id, i);
													else
														(g === 0 ? setLocadores : setLocatarios)((a) =>
															a.map((x, j) => (j === i ? novo : x)),
														);
												}}
											/>
											{p.conjuge && (
												<>
													<h4>Cônjuge de {p.nome}</h4>
													<PessoaContrato
														pessoa={p.conjuge}
														rotulo="Cônjuge"
														prefixo={`${g === 0 ? "locadores" : "locatarios"}.${String(i)}.conjuge`}
														invalidos={{}}
														contatos={opcoes.contatos}
														usados={usados}
														conjuge
														semEndereco
														onChange={(novo) =>
															(g === 0 ? setLocadores : setLocatarios)((a) =>
																a.map((x, j) => (j === i ? { ...p, conjuge: novo } : x)),
															)
														}
													/>
												</>
											)}
											<button
												type="button"
												className="crm-text-button"
												onClick={() =>
													(g === 0 ? setLocadores : setLocatarios)((a) =>
														a.filter((_, j) => j !== i),
													)
												}
											>
												Remover {p.nome}
											</button>
										</details>
									) : (
										<p key={p.contato_id}>
											{p.nome}{" "}
											<button
												type="button"
												className="crm-text-button"
												onClick={() =>
													(g === 0 ? setLocadores : setLocatarios)((a) =>
														a.filter((_, j) => j !== i),
													)
												}
											>
												Remover {p.nome}
											</button>
										</p>
									),
								)}
								{!venda && (
									<SeletorBusca
										label={`Adicionar ${rotulos[g]?.toLowerCase() ?? ""}`}
										valor=""
										opcoes={opcoes.contatos
											.filter((c) => !usados.has(c.id))
											.map((c) => ({ value: c.id, label: c.nome }))}
										onChange={(id) => void adicionar(g === 0 ? 0 : 1, id)}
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
									onChange={(e) => {
										const valor = valorMoeda(e.target.value);
										setAluguel(valor);
										setComissao(((Number(valor) * Number(percentual)) / 100).toFixed(2));
									}}
								/>
							</label>
							{modalidade === "venda" ? (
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
											onChange={(e) => {
												setPercentual(e.target.value);
												setComissao(((Number(aluguel) * Number(e.target.value)) / 100).toFixed(2));
											}}
										/>
									</label>
									<label className="crm-field">
										Comissão (R$)
										<input
											inputMode="numeric"
											value={moeda(comissao)}
											onChange={(e) => {
												const v = valorMoeda(e.target.value);
												setComissao(v);
												setPercentual(
													Number(aluguel) > 0 ? String((Number(v) / Number(aluguel)) * 100) : "0",
												);
											}}
										/>
									</label>
								</>
							) : (
								<>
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
											onChange={(e) => setDiaPagamento(Number(e.target.value))}
										/>
									</label>
								</>
							)}
						</div>
					</section>
					{venda && (
						<section className="crm-form-card">
							<header>
								<span>04</span>
								<h2>Dados da compra e venda de herdeiros</h2>
							</header>
							<div className="crm-form-grid">
								{SALE_FIELDS.filter((k) => k !== "comissao").map((k) => (
									<label className="crm-field" key={k}>
										{CAMPOS_VENDA[k]}
										<textarea
											rows={2}
											value={
												VALORES_VENDA.includes(k) ? moeda(vendaCampos[k]) : (vendaCampos[k] ?? "")
											}
											onChange={(e) =>
												setVendaCampos((a) => ({
													...a,
													[k]: VALORES_VENDA.includes(k)
														? valorMoeda(e.target.value)
														: e.target.value,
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
									onChange={(e) => {
										const f = e.target.files?.[0];
										if (f && (f.size > 10485760 || !/\.(docx|pdf)$/i.test(f.name))) {
											setErro("Selecione PDF ou Word de até 10 MB.");
											return;
										}
										setArquivo(f ?? null);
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
