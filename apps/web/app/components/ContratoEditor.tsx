"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
	LEASE_PAYMENTS,
	agreementDetailResponse,
	agreementFileResponse,
	agreementWriteResponse,
	propertyDetailResponse,
	contactDetailResponse,
	contactSpouseResponse,
	type AgreementDetail,
	type AgreementSettingsData,
	type FormOptions,
} from "@crm/shared";
import { enviarApi, enviarArquivo } from "@/lib/api-client";
import {
	INDICES,
	dataBR,
	dataISO,
	hoje,
	mascaraData,
	moeda,
	pessoaVazia,
	pessoaDoContato,
	somarMeses,
	validarLocacao,
	valorMoeda,
	type PessoaForm,
} from "@/lib/contrato";
import { pagamentoNoMes } from "@/lib/contratos-painel";
import PessoaContrato from "./PessoaContrato";
import SeletorBusca from "./SeletorBusca";
import { mensagemDeErro } from "./tipos";

type Grupo = "locadores" | "locatarios" | "fiadores";
type Garantia = "fiador" | "seguro" | "caucao";
type CampoData = "inicio" | "fim" | "vencimento" | "assinatura";
type CampoValor = "aluguel" | "condominio" | "garantia_valor";
type CampoTexto =
	| "titulo"
	| "uso"
	| "cidade_assinatura"
	| "endereco_imovel"
	| "descricao_imovel"
	| "encargos"
	| "garantia_descricao"
	| "clausulas";

/** Dados da locação como o formulário os edita. */
interface Estado {
	com_administracao: boolean;
	administracao_valor?: string | null;
	titulo: string;
	imovel_id: string;
	garantia: Garantia | "";
	locadores: PessoaForm[];
	locatarios: PessoaForm[];
	fiadores: PessoaForm[];
	testemunhas: { nome: string; cpf: string }[];
	endereco_imovel: string;
	descricao_imovel: string;
	uso: string;
	encargos: string;
	pagamento: string;
	indice_reajuste: string;
	garantia_descricao: string;
	garantia_valor: string;
	clausula_garantia: string;
	clausulas: string;
	cidade_assinatura: string;
	inicio: string;
	fim: string;
	assinatura: string;
	vencimento: string;
	dia_pagamento?: number;
	aluguel: string;
	condominio: string;
	condominio_incluso: boolean;
	agua_inclusa: boolean;
	gas_incluso: boolean;
	padroes: { multa_atraso: string; juros_mensal: string; multa_rescisao: string };
	configuracao_versao: number | null;
}

const PAGAMENTOS: Record<(typeof LEASE_PAYMENTS)[number], string> = {
	dinheiro: "Dinheiro",
	pix: "Pix",
	cheque: "Cheque",
	boleto: "Boleto",
	transferencia: "Transferência",
};
const GRUPOS: [Grupo, string, string][] = [
	["locadores", "Proprietários / locadores", "Proprietário"],
	["locatarios", "Inquilinos / locatários", "Inquilino"],
	["fiadores", "Fiadores", "Fiador"],
];
const CHAVE_CLAUSULA = {
	fiador: "clausula_fiador",
	seguro: "clausula_seguro",
	caucao: "clausula_caucao",
} as const;

/**
 * Estado inicial do formulário: um contrato novo com os padrões da configuração, ou a versão
 * salva do contrato aberto.
 *
 * @param config - Configuração padrão.
 * @param versao - Versão da configuração.
 * @param inicial - Contrato aberto, se houver.
 *
 * @returns O estado do formulário.
 */
function iniciar(config: AgreementSettingsData, versao: number, inicial?: AgreementDetail): Estado {
	const d = inicial?.dados;
	if (d?.externo && d.modalidade === "locacao") {
		const base = iniciar(config, versao);
		const completo = "garantia" in d;
		const garantia = completo
			? d.garantia
			: ((["fiador", "seguro", "caucao"] as const).find((g) => g === d.gestao?.garantia) ?? "");
		return {
			...base,
			...(completo ? d : {}),
			administracao_valor: d.administracao_valor,
			titulo: d.titulo,
			imovel_id: d.imovel_id,
			locadores: d.locadores.map((p) => ({ ...pessoaVazia(), ...p })),
			locatarios: d.locatarios.map((p) => ({ ...pessoaVazia(), ...p })),
			aluguel: d.aluguel,
			inicio: d.inicio,
			fim: d.fim,
			garantia,
			uso: completo ? d.uso : d.gestao?.uso || base.uso,
			dia_pagamento:
				d.dia_pagamento ??
				d.gestao?.dia_pagamento ??
				Number((d.gestao?.vencimento || d.inicio).slice(-2)),
			vencimento: completo ? d.vencimento : d.gestao?.vencimento || somarMeses(d.inicio, 1),
			com_administracao: !!d.com_administracao,
			clausula_garantia: completo
				? d.clausula_garantia
				: garantia
					? config[CHAVE_CLAUSULA[garantia]]
					: "",
		};
	}
	const salvo = d && !d.externo && d.modalidade === "locacao" ? d : undefined;
	if (salvo)
		return {
			...salvo,
			dia_pagamento: salvo.dia_pagamento ?? Number(salvo.vencimento.slice(-2)),
			com_administracao: !!salvo.com_administracao,
			descricao_imovel: salvo.descricao_imovel,
		};
	return {
		titulo: "Contrato de locação",
		com_administracao: true,
		imovel_id: "",
		garantia: "",
		locadores: [],
		locatarios: [],
		fiadores: [],
		testemunhas: [],
		endereco_imovel: "",
		descricao_imovel: "",
		uso: "Residencial",
		encargos: "",
		pagamento: "boleto",
		indice_reajuste: config.indice_reajuste,
		garantia_descricao: "",
		garantia_valor: "",
		clausula_garantia: "",
		clausulas: "",
		cidade_assinatura: "João Pessoa",
		inicio: "",
		fim: "",
		assinatura: hoje(),
		vencimento: "",
		aluguel: "",
		condominio: "",
		condominio_incluso: false,
		agua_inclusa: false,
		gas_incluso: false,
		padroes: {
			multa_atraso: config.multa_atraso,
			juros_mensal: config.juros_mensal,
			multa_rescisao: config.multa_rescisao,
		},
		configuracao_versao: versao,
	};
}

/**
 * Rental contract form: guarantee, property, parties (with spouses), terms and signing, plus the
 * documents of the saved version. Each save creates a version; a conflicting save is refused.
 *
 * @param props - Component props.
 * @param props.config - Default settings for new contracts and their version.
 * @param props.config.dados - The settings.
 * @param props.config.versao - Version of the settings.
 * @param props.opcoes - Properties and contacts to pick from.
 * @param props.gestor - Management: downloads the Word and PDF.
 * @param props.inicial - Contract being edited; empty for a new one.
 *
 * @returns The rendered element.
 */
export default function ContratoEditor({
	config,
	opcoes,
	gestor,
	inicial,
	externo = inicial?.dados.externo ?? false,
	enderecoInicial,
}: {
	config: { dados: AgreementSettingsData; versao: number };
	opcoes: FormOptions;
	gestor: boolean;
	externo?: boolean;
	enderecoInicial?: string;
	inicial?: AgreementDetail;
}) {
	const router = useRouter();
	const [d, setD] = useState<Estado>(() => {
			const estado = iniciar(config.dados, config.versao, inicial);
			return { ...estado, endereco_imovel: estado.endereco_imovel || enderecoInicial || "" };
		}),
		[registro, setRegistro] = useState(inicial),
		[erro, setErro] = useState(""),
		[mensagem, setMensagem] = useState(""),
		[busy, setBusy] = useState(false),
		[invalidos, setInvalidos] = useState<Record<string, string>>({}),
		[datas, setDatas] = useState<Partial<Record<CampoData, string>>>({}),
		[arquivo, setArquivo] = useState<File | null>(null);
	const fimManual = useRef(!!inicial),
		seqImovel = useRef(0),
		vencimentoManual = useRef(!!inicial);
	const usados = new Set(
		[...d.locadores, ...d.locatarios, ...d.fiadores].flatMap((p) =>
			[p.contato_id, p.conjuge?.contato_id].filter((x): x is string => !!x),
		),
	);
	const mudar = <K extends keyof Estado>(k: K, v: Estado[K]) => {
		setD((a) => ({ ...a, [k]: v }));
		setInvalidos((a) => {
			const { [k]: _removido, ...resto } = a;
			return resto;
		});
		setMensagem("");
	};
	const aviso = (k: string) =>
		invalidos[k] ? (
			<b className="crm-field-error-icon" title={invalidos[k]} aria-hidden="true">
				!
			</b>
		) : null;
	async function selecionarImovel(id: string) {
		const seq = ++seqImovel.current;
		mudar("imovel_id", id);
		setBusy(true);
		setErro("");
		try {
			const r = await enviarApi(`/imoveis/${id}`, propertyDetailResponse, { method: "GET" });
			if (!r || seq !== seqImovel.current) return;
			const i = r.dados;
			const proprietarios = await Promise.all(
				(i.proprietarios ?? []).map(async (owner) => {
					const c = await enviarApi(`/contatos/${owner.id}`, contactDetailResponse, {
						method: "GET",
					});
					if (!c) throw new Error("Não foi possível carregar o proprietário.");
					const pessoa = pessoaDoContato(c.dados);
					const vinculo = await enviarApi(`/contatos/${owner.id}/conjuges`, contactSpouseResponse, {
						method: "GET",
					});
					if (vinculo?.dados.sem_acesso)
						throw new Error(
							"Solicite acesso ao cônjuge do proprietário para completar o contrato.",
						);
					if (vinculo?.dados.conjuge_id) {
						const conjuge = await enviarApi(
							`/contatos/${vinculo.dados.conjuge_id}`,
							contactDetailResponse,
							{ method: "GET" },
						);
						if (conjuge) pessoa.conjuge = pessoaDoContato(conjuge.dados);
					}
					return pessoa;
				}),
			);
			if (seq !== seqImovel.current) return;
			const ocupados = new Set(
				[...d.locatarios, ...d.fiadores]
					.flatMap((p) => [p.contato_id, p.conjuge?.contato_id])
					.filter(Boolean),
			);
			if (
				proprietarios.some(
					(p) => ocupados.has(p.contato_id) || (p.conjuge && ocupados.has(p.conjuge.contato_id)),
				)
			)
				throw new Error(
					"O proprietário ou cônjuge já está selecionado em outro papel. Revise os participantes.",
				);
			setD((a) => ({
				...a,
				...(proprietarios.length ? { locadores: proprietarios } : {}),
				endereco_imovel: [
					i.logradouro,
					i.numero,
					i.numero_apartamento ? `Apt ${i.numero_apartamento}` : "",
					i.complemento,
					i.bairro,
					i.cidade,
					i.estado,
					i.cep,
				]
					.filter(Boolean)
					.join(", "),
				aluguel: i.valor_aluguel ? String(i.valor_aluguel) : a.aluguel,
				condominio: i.valor_condominio ? String(i.valor_condominio) : a.condominio,
			}));
			setMensagem(
				"Endereço, valores e proprietários disponíveis preenchidos. Confira os participantes.",
			);
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			if (seq === seqImovel.current) setBusy(false);
		}
	}
	function mudarData(k: CampoData, texto: string) {
		const v = mascaraData(texto),
			iso = dataISO(v);
		setDatas((a) => ({ ...a, [k]: v }));
		if (k === "fim") fimManual.current = true;
		if (k === "vencimento") vencimentoManual.current = true;
		setD((a) => ({
			...a,
			[k]: iso,
			...(k === "inicio" && iso
				? {
						vencimento: pagamentoNoMes(
							vencimentoManual.current
								? (a.dia_pagamento ?? Number(iso.slice(-2)))
								: Number(iso.slice(-2)),
							somarMeses(iso, 1).slice(0, 7),
						),
						dia_pagamento: vencimentoManual.current ? a.dia_pagamento : Number(iso.slice(-2)),
					}
				: {}),
			...(k === "inicio" && iso && !fimManual.current
				? { fim: somarMeses(iso, config.dados.prazo_meses) }
				: {}),
		}));
		if (k === "inicio" && iso && !fimManual.current)
			setDatas((a) => ({ ...a, fim: dataBR(somarMeses(iso, config.dados.prazo_meses)) }));
		if (k === "inicio" && iso && !vencimentoManual.current)
			setDatas((a) => ({ ...a, vencimento: dataBR(somarMeses(iso, 1)) }));
		setMensagem("");
	}
	function trocarGarantia(v: string) {
		const g = (["fiador", "seguro", "caucao"] as const).find((x) => x === v);
		if (
			d.fiadores.length &&
			g !== "fiador" &&
			!window.confirm("Ao trocar a garantia, os fiadores serão retirados desta versão. Continuar?")
		)
			return;
		setD((a) => ({
			...a,
			garantia: g ?? "",
			fiadores: g === "fiador" ? a.fiadores : [],
			clausula_garantia: g ? config.dados[CHAVE_CLAUSULA[g]] : "",
		}));
		setMensagem("");
	}
	function mudarPessoa(grupo: Grupo, i: number, p: PessoaForm) {
		setInvalidos({});
		setD((a) => ({ ...a, [grupo]: a[grupo].map((x, j) => (j === i ? p : x)) }));
		setMensagem("");
	}
	async function salvar() {
		const campos = validarLocacao({ ...d, condominio: d.condominio }, externo);
		if (externo && !registro && !arquivo) campos.arquivo = "Selecione o arquivo do contrato.";
		setInvalidos(campos);
		if (Object.keys(campos).length) {
			setErro(Object.values(campos).join(" "));
			window.scrollTo({ top: 0, behavior: "smooth" });
			return;
		}
		setBusy(true);
		setErro("");
		try {
			const r = await enviarApi(
				registro ? `/contratos/${registro.id}` : "/contratos",
				agreementWriteResponse,
				{
					method: registro ? "PUT" : "POST",
					body: {
						dados: { ...d, modalidade: "locacao", externo },
						versao: registro?.versao,
					},
				},
			);
			if (!r) return;
			// Keep the created version when upload fails, so retry cannot create a duplicate contract.
			const salvo = await enviarApi(`/contratos/${r.dados.id}`, agreementDetailResponse, {
				method: "GET",
			});
			if (salvo) setRegistro(salvo.dados);
			if (externo && arquivo) {
				await enviarArquivo(`/contratos/${r.dados.id}/documentos`, agreementFileResponse, arquivo);
				setArquivo(null);
			}
			router.push("/contratos?modalidade=locacao");
			router.refresh();
		} catch (e) {
			setErro(mensagemDeErro(e));
			window.scrollTo({ top: 0, behavior: "smooth" });
		} finally {
			setBusy(false);
		}
	}
	async function anexar() {
		if (!arquivo || !registro) return;
		setBusy(true);
		setErro("");
		try {
			await enviarArquivo(`/contratos/${registro.id}/documentos`, agreementFileResponse, arquivo);
			const novo = await enviarApi(`/contratos/${registro.id}`, agreementDetailResponse, {
				method: "GET",
			});
			if (novo) setRegistro(novo.dados);
			setArquivo(null);
			setMensagem("Arquivo externo anexado.");
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	const campoData = (k: CampoData, n: string) => (
		<div className="crm-field" key={k}>
			<span>
				<label htmlFor={`contrato-data-${k}`}>
					{n} {aviso(k)}
				</label>
				{k === "inicio" && (
					<button
						type="button"
						className="crm-text-button"
						onClick={() => mudarData("inicio", dataBR(hoje()))}
					>
						Hoje
					</button>
				)}
			</span>
			<input
				id={`contrato-data-${k}`}
				aria-label={n}
				aria-invalid={!!invalidos[k]}
				inputMode="numeric"
				placeholder="DD/MM/AAAA"
				maxLength={10}
				value={datas[k] ?? dataBR(d[k])}
				onChange={(e) => mudarData(k, e.target.value)}
			/>
		</div>
	);
	const campoValor = (k: CampoValor, n: string) => (
		<label className="crm-field" key={k}>
			<span>
				{n} {aviso(k)}
			</span>
			<input
				aria-invalid={!!invalidos[k]}
				inputMode="numeric"
				placeholder="R$ 0,00"
				value={moeda(d[k])}
				onChange={(e) => mudar(k, valorMoeda(e.target.value))}
			/>
		</label>
	);
	const texto = (k: CampoTexto, n: string, linhas = 3) => (
		<label className="crm-field" key={k}>
			<span>
				{n} {aviso(k)}
			</span>
			<textarea
				rows={linhas}
				maxLength={k === "clausulas" ? 20000 : 2000}
				value={d[k]}
				onChange={(e) => mudar(k, e.target.value)}
			/>
		</label>
	);
	const pendencias = registro?.pendencias ?? [];
	return (
		<>
			<Link
				className="crm-secondary"
				href={`/contratos?modalidade=locacao${registro ? `&contrato=${registro.id}` : ""}`}
			>
				← Voltar aos contratos
			</Link>
			<div className="crm-page-heading">
				<div>
					<h1>{registro ? "Contrato de locação" : "Novo contrato"}</h1>
					<p>
						{registro ? `Versão ${String(registro.versao)}` : "Minuta"} · Preenchimento e documentos
					</p>
				</div>
			</div>
			{erro && (
				<p role="alert" className="crm-error-banner">
					{erro}
				</p>
			)}
			{mensagem && (
				<p role="status" className="crm-notice">
					{mensagem}
				</p>
			)}
			<div className="crm-contract-layout">
				<div className="crm-contract-form">
					<fieldset disabled={busy} className="crm-contract-fieldset">
						<legend className="sr-only">Dados do contrato</legend>
						<section className="crm-form-card">
							<header>
								<span>01</span>
								<h2>Garantia do contrato</h2>
							</header>
							<label className="crm-field">
								<span>Garantia {aviso("garantia")}</span>
								<select
									aria-invalid={!!invalidos.garantia}
									value={d.garantia}
									onChange={(e) => trocarGarantia(e.target.value)}
								>
									<option value="">Selecione</option>
									<option value="fiador">Fiador</option>
									<option value="seguro">Seguro-fiança</option>
									<option value="caucao">Caução</option>
								</select>
							</label>
						</section>
						<section className="crm-form-card">
							<header>
								<span>02</span>
								<h2>Identificação e imóvel</h2>
							</header>
							<label className="crm-field">
								Nome do contrato
								<input
									maxLength={200}
									value={d.titulo}
									onChange={(e) => mudar("titulo", e.target.value)}
								/>
							</label>
							<div className="crm-form-grid">
								<div>
									{aviso("imovel_id")}
									<SeletorBusca
										label="Imóvel"
										valor={d.imovel_id}
										opcoes={opcoes.imoveis
											.filter((i) => !i.possui_contrato || i.id === d.imovel_id)
											.map((i) => ({
												value: i.id,
												label: `${i.titulo ?? i.tipo_imovel} · ${i.codigo_referencia}`,
											}))}
										onChange={(id) => void selecionarImovel(id)}
									/>
								</div>
								<label className="crm-field">
									Destinação
									<input
										value={d.uso}
										maxLength={200}
										onChange={(e) => mudar("uso", e.target.value)}
									/>
								</label>
							</div>
							{texto("endereco_imovel", "Endereço completo do imóvel")}
							{texto("descricao_imovel", "Descrição e identificação registral")}
						</section>
						<section className="crm-form-card">
							<header>
								<span>03</span>
								<h2>Participantes</h2>
							</header>
							<p className="crm-muted">
								Campos que estiverem vazios no contato serão completados ao salvar. Dados já
								cadastrados serão preservados.
							</p>
							{GRUPOS.filter(([g]) => g !== "fiadores" || d.garantia === "fiador").map(
								([grupo, titulo, rotulo]) => (
									<div className="crm-contract-group" key={grupo}>
										<div className="crm-phone-heading">
											<h3>
												{titulo} {aviso(grupo)}
											</h3>
											<button
												type="button"
												className="crm-secondary"
												disabled={d[grupo].length >= 10}
												onClick={() => mudar(grupo, [...d[grupo], pessoaVazia()])}
											>
												+ Adicionar {rotulo.toLowerCase()}
											</button>
										</div>
										{d[grupo].map((p, i) => (
											<details key={i} className="crm-contract-person" open>
												<summary>{p.nome || `${rotulo} ${String(i + 1)}`}</summary>
												<PessoaContrato
													pessoa={p}
													rotulo={rotulo}
													prefixo={`${grupo}.${String(i)}`}
													invalidos={invalidos}
													contatos={opcoes.contatos}
													usados={usados}
													semEndereco={grupo === "locatarios"}
													onChange={(novo) => mudarPessoa(grupo, i, novo)}
												/>
												{p.conjuge && (
													<>
														<h4>Cônjuge de {p.nome || rotulo}</h4>
														<PessoaContrato
															pessoa={p.conjuge}
															rotulo="Cônjuge"
															prefixo={`${grupo}.${String(i)}.conjuge`}
															invalidos={invalidos}
															contatos={opcoes.contatos}
															usados={usados}
															conjuge
															semEndereco
															onChange={(novo) => mudarPessoa(grupo, i, { ...p, conjuge: novo })}
														/>
													</>
												)}
												<button
													type="button"
													className="crm-text-button crm-contract-remove"
													onClick={() =>
														mudar(
															grupo,
															d[grupo].filter((_, j) => j !== i),
														)
													}
												>
													Remover {rotulo.toLowerCase()}
												</button>
											</details>
										))}
									</div>
								),
							)}
						</section>
						<section className="crm-form-card">
							<header>
								<span>04</span>
								<h2>Prazo e valores</h2>
							</header>
							<div className="crm-contract-inclusions">
								{(
									[
										["condominio_incluso", "Condomínio incluso"],
										["agua_inclusa", "Água inclusa"],
										["gas_incluso", "Gás incluso"],
									] as const
								).map(([k, n]) => (
									<label key={k} className="crm-private-switch">
										<input
											type="checkbox"
											checked={d[k]}
											onChange={(e) => mudar(k, e.target.checked)}
										/>
										{n}
									</label>
								))}
							</div>
							<div className="crm-form-grid">
								{campoData("inicio", "Início")}
								{campoData("fim", "Término")}
								{campoValor("aluguel", "Aluguel mensal")}
								<label className="crm-field">
									Administração (R$)
									<input
										aria-label="Administração (R$)"
										inputMode="numeric"
										value={moeda(
											d.administracao_valor ??
												registro?.dados.gestao?.administracao_valor ??
												String(
													(Number(d.aluguel || 0) *
														Number(registro?.dados.gestao?.administracao_percentual ?? 10)) /
														100,
												),
										)}
										onChange={(e) =>
											mudar("administracao_valor", valorMoeda(e.target.value) || null)
										}
									/>
									<small>
										Referência: {registro?.dados.gestao?.administracao_percentual ?? "10"}%
									</small>
								</label>
								{!d.condominio_incluso && campoValor("condominio", "Condomínio")}
								<label>
									Dia de pagamento
									<input
										type="number"
										min={1}
										max={31}
										step={1}
										value={d.dia_pagamento ?? ""}
										aria-invalid={!!invalidos.dia_pagamento}
										onChange={(e) => {
											vencimentoManual.current = true;
											const dia = e.target.value === "" ? 0 : Number(e.target.value);
											setD((a) => ({
												...a,
												dia_pagamento: dia,
												vencimento: pagamentoNoMes(dia, somarMeses(a.inicio, 1).slice(0, 7)),
											}));
										}}
									/>
									{invalidos.dia_pagamento && (
										<small className="crm-field-error">! {invalidos.dia_pagamento}</small>
									)}
								</label>
								<label className="crm-field">
									<span>Índice de reajuste {aviso("indice_reajuste")}</span>
									<select
										aria-invalid={!!invalidos.indice_reajuste}
										value={d.indice_reajuste}
										onChange={(e) => mudar("indice_reajuste", e.target.value)}
									>
										{INDICES.map((v) => (
											<option key={v}>{v}</option>
										))}
									</select>
								</label>
								<label className="crm-field">
									<span>Forma de pagamento {aviso("pagamento")}</span>
									<select
										aria-invalid={!!invalidos.pagamento}
										value={d.pagamento}
										onChange={(e) => mudar("pagamento", e.target.value)}
									>
										<option value="">Selecione</option>
										{LEASE_PAYMENTS.map((v) => (
											<option key={v} value={v}>
												{PAGAMENTOS[v]}
											</option>
										))}
									</select>
								</label>
							</div>
							{texto("encargos", "Encargos e responsabilidades")}
							{d.garantia === "caucao" && campoValor("garantia_valor", "Valor da caução")}
							{texto("garantia_descricao", "Identificação e condições da garantia")}
						</section>
						<section className="crm-form-card">
							<header>
								<span>05</span>
								<h2>Condições e assinatura</h2>
							</header>
							<label className="crm-private-switch">
								<input
									type="checkbox"
									checked={d.com_administracao}
									onChange={(e) => setD((a) => ({ ...a, com_administracao: e.target.checked }))}
								/>
								Com administração
							</label>
							{texto("clausulas", "Cláusulas e condições adicionais")}
							<div className="crm-form-grid">
								<label className="crm-field">
									<span>Cidade da assinatura {aviso("cidade_assinatura")}</span>
									<input
										aria-invalid={!!invalidos.cidade_assinatura}
										value={d.cidade_assinatura}
										maxLength={200}
										onChange={(e) => mudar("cidade_assinatura", e.target.value)}
									/>
								</label>
								{campoData("assinatura", "Data da assinatura")}
							</div>
							<h3>Testemunhas</h3>
							{d.testemunhas.map((p, i) => (
								<div className="crm-form-grid" key={i}>
									{(
										[
											["nome", "Nome"],
											["cpf", "CPF"],
										] as const
									).map(([k, n]) => (
										<label className="crm-field" key={k}>
											{n} da testemunha {i + 1}
											<input
												value={p[k]}
												onChange={(e) =>
													mudar(
														"testemunhas",
														d.testemunhas.map((x, j) =>
															j === i ? { ...x, [k]: e.target.value } : x,
														),
													)
												}
											/>
										</label>
									))}
									<button
										type="button"
										className="crm-text-button"
										onClick={() =>
											mudar(
												"testemunhas",
												d.testemunhas.filter((_, j) => j !== i),
											)
										}
									>
										Remover testemunha {i + 1}
									</button>
								</div>
							))}
							{d.testemunhas.length < 2 && (
								<button
									type="button"
									className="crm-secondary"
									onClick={() => mudar("testemunhas", [...d.testemunhas, { nome: "", cpf: "" }])}
								>
									+ Testemunha
								</button>
							)}
						</section>
					</fieldset>
					<footer className="crm-form-save">
						<span>Cada gravação cria uma versão do contrato.</span>
						<button className="crm-primary" disabled={busy} onClick={() => void salvar()}>
							{busy ? "Processando…" : "Salvar contrato"}
						</button>
					</footer>
				</div>
				<aside className="crm-contract-sidebar" aria-label="Documentos do contrato">
					<section className="crm-sheet">
						<h2>Documentos</h2>
						{gestor && (
							<Link href="/contratos/configuracao" className="crm-text-button">
								Configuração padrão →
							</Link>
						)}
						{registro && gestor && !externo ? (
							pendencias.length ? (
								<details open>
									<summary>Pendências para gerar</summary>
									<ul>
										{pendencias.map((p, i) => (
											<li key={i}>{p}</li>
										))}
									</ul>
								</details>
							) : (
								<div className="crm-contract-downloads">
									<a
										className="crm-secondary"
										href={`/api/contratos/${registro.id}/baixar/docx`}
										download
									>
										Baixar Word
									</a>
									<Link
										className="crm-secondary"
										href={`/contratos/${registro.id}/visualizar`}
										target="_blank"
										rel="noopener noreferrer"
									>
										Visualizar PDF
									</Link>
								</div>
							)
						) : (
							<p className="crm-muted">
								{gestor
									? externo
										? "O arquivo externo será preservado junto aos dados do contrato."
										: "Salve o contrato para gerar o Word e o PDF."
									: "Downloads disponíveis para Administrador/Gerente."}
							</p>
						)}
					</section>
					<section className="crm-sheet">
						<h2>Contrato externo</h2>
						<p className="crm-muted">
							Anexe uma versão concluída fora do CRM. PDF ou Word, até 10 MB.
						</p>
						<label className="crm-secondary crm-file-button">
							{externo ? "Selecionar contrato (PDF ou Word)" : "Selecionar arquivo"}
							<input
								type="file"
								accept=".pdf,.docx"
								disabled={(!registro && !externo) || busy}
								onChange={(e) => {
									const f = e.target.files?.[0];
									if (f && (f.size > 10485760 || !/\.(pdf|docx)$/i.test(f.name))) {
										setErro("Envie PDF ou DOCX de até 10 MB.");
										return;
									}
									setArquivo(f ?? null);
								}}
							/>
						</label>
						{!registro && !externo && <p className="crm-muted">Salve o contrato para anexar.</p>}
						{arquivo && <p>{arquivo.name}</p>}
						<button
							type="button"
							className="crm-primary"
							disabled={!arquivo || !registro || busy}
							onClick={() => void anexar()}
						>
							Anexar
						</button>
						<ul className="crm-contract-files">
							{registro?.arquivos.map((a) => (
								<li key={a.id}>
									<span>
										{a.nome}
										<small> Versão {a.versao}</small>
									</span>
									{gestor && (
										<a href={`/api/contratos/${registro.id}/documentos/${a.id}`} download>
											Baixar
										</a>
									)}
								</li>
							))}
						</ul>
					</section>
					{registro && (
						<section className="crm-sheet">
							<h2>Histórico de versões</h2>
							{registro.versoes.map((v) => (
								<div className="crm-contract-version" key={v.versao}>
									<p>
										Versão {v.versao} · {new Date(v.criado_em).toLocaleDateString("pt-BR")}
									</p>
									{gestor && !v.externo && (
										<>
											<a
												href={`/api/contratos/${registro.id}/baixar/docx?versao=${String(v.versao)}`}
												download
												aria-label={`Word da versão ${String(v.versao)}`}
											>
												Word
											</a>
											<Link
												href={`/contratos/${registro.id}/visualizar?versao=${String(v.versao)}`}
												target="_blank"
												rel="noopener noreferrer"
												aria-label={`PDF da versão ${String(v.versao)}`}
											>
												PDF
											</Link>
										</>
									)}
								</div>
							))}
						</section>
					)}
				</aside>
			</div>
		</>
	);
}
