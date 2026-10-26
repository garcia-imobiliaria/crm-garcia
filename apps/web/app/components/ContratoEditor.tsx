"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
	AGREEMENT_SIGNING_CITY,
	agreementDetailResponse,
	agreementFileResponse,
	agreementWriteResponse,
	LEASE_PAYMENTS,
	propertyDetailResponse,
} from "@crm/shared";

import { enviarApi, enviarArquivo } from "@/lib/api-client";
import {
	dataBR,
	dataISO,
	hoje,
	INDICES,
	mascaraData,
	moeda,
	pessoaVazia,
	somarMeses,
	validarLocacao,
	valorMoeda,
} from "@/lib/contrato";

import PessoaContrato from "./PessoaContrato";
import SeletorBusca from "./SeletorBusca";
import { mensagemDeErro } from "./tipos";

import type { AgreementDetail, AgreementSettingsData, FormOptions } from "@crm/shared";

import type { PessoaForm } from "@/lib/contrato";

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
	const dados = inicial?.dados;
	const salvo = dados && !dados.externo && dados.modalidade === "locacao" ? dados : undefined;
	if (salvo)
		return {
			...salvo,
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
		pagamento: "",
		indice_reajuste: config.indice_reajuste,
		garantia_descricao: "",
		garantia_valor: "",
		clausula_garantia: "",
		clausulas: "",
		cidade_assinatura: AGREEMENT_SIGNING_CITY,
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
}: {
	config: { dados: AgreementSettingsData; versao: number };
	opcoes: FormOptions;
	gestor: boolean;
	inicial?: AgreementDetail;
}) {
	const router = useRouter();
	const [formulario, setFormulario] = useState<Estado>(() =>
			iniciar(config.dados, config.versao, inicial),
		),
		[registro, setRegistro] = useState(inicial),
		[erro, setErro] = useState(""),
		[mensagem, setMensagem] = useState(""),
		[busy, setBusy] = useState(false),
		[invalidos, setInvalidos] = useState<Record<string, string>>({}),
		[datas, setDatas] = useState<Partial<Record<CampoData, string>>>({}),
		[arquivo, setArquivo] = useState<File | null>(null);
	const fimManual = useRef(!!inicial),
		seqImovel = useRef(0);
	const usados = new Set(
		[...formulario.locadores, ...formulario.locatarios, ...formulario.fiadores].flatMap((pessoa) =>
			[pessoa.contato_id, pessoa.conjuge?.contato_id].filter(
				(contatoId): contatoId is string => !!contatoId,
			),
		),
	);
	const mudar = <K extends keyof Estado>(campo: K, valor: Estado[K]) => {
		setFormulario((atual) => ({ ...atual, [campo]: valor }));
		setInvalidos((atual) => {
			const { [campo]: _removido, ...resto } = atual;
			return resto;
		});
		setMensagem("");
	};
	const aviso = (campo: string) =>
		invalidos[campo] ?
			<b className="crm-field-error-icon" title={invalidos[campo]} aria-hidden="true">
				!
			</b>
		:	null;
	async function selecionarImovel(id: string) {
		const seq = ++seqImovel.current;
		mudar("imovel_id", id);
		setBusy(true);
		setErro("");
		try {
			const resposta = await enviarApi(`/imoveis/${id}`, propertyDetailResponse, { method: "GET" });
			if (!resposta || seq !== seqImovel.current) return;
			const imovel = resposta.dados;
			setFormulario((atual) => ({
				...atual,
				endereco_imovel: [
					imovel.logradouro,
					imovel.numero,
					imovel.numero_apartamento ? `Apt ${imovel.numero_apartamento}` : "",
					imovel.complemento,
					imovel.bairro,
					imovel.cidade,
					imovel.estado,
					imovel.cep,
				]
					.filter(Boolean)
					.join(", "),
				aluguel: imovel.valor_aluguel ? String(imovel.valor_aluguel) : atual.aluguel,
				condominio: imovel.valor_condominio ? String(imovel.valor_condominio) : atual.condominio,
			}));
			setMensagem("Endereço e valores preenchidos. Confira os dados e selecione os participantes.");
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			if (seq === seqImovel.current) setBusy(false);
		}
	}
	function mudarData(campo: CampoData, texto: string) {
		const valor = mascaraData(texto),
			iso = dataISO(valor);
		setDatas((atual) => ({ ...atual, [campo]: valor }));
		if (campo === "fim") fimManual.current = true;
		setFormulario((atual) => ({
			...atual,
			[campo]: iso,
			...(campo === "inicio" && iso && !fimManual.current ?
				{ fim: somarMeses(iso, config.dados.prazo_meses) }
			:	{}),
		}));
		if (campo === "inicio" && iso && !fimManual.current)
			setDatas((atual) => ({ ...atual, fim: dataBR(somarMeses(iso, config.dados.prazo_meses)) }));
		setMensagem("");
	}
	function trocarGarantia(valor: string) {
		const garantia = (["fiador", "seguro", "caucao"] as const).find((opcao) => opcao === valor);
		if (
			formulario.fiadores.length &&
			garantia !== "fiador" &&
			!window.confirm("Ao trocar a garantia, os fiadores serão retirados desta versão. Continuar?")
		)
			return;
		setFormulario((atual) => ({
			...atual,
			garantia: garantia ?? "",
			fiadores: garantia === "fiador" ? atual.fiadores : [],
			clausula_garantia: garantia ? config.dados[CHAVE_CLAUSULA[garantia]] : "",
		}));
		setMensagem("");
	}
	function mudarPessoa(grupo: Grupo, posicao: number, pessoa: PessoaForm) {
		setInvalidos({});
		setFormulario((atual) => ({
			...atual,
			[grupo]: atual[grupo].map((existente, posicaoExistente) =>
				posicaoExistente === posicao ? pessoa : existente,
			),
		}));
		setMensagem("");
	}
	async function salvar() {
		const campos = validarLocacao({ ...formulario, condominio: formulario.condominio });
		setInvalidos(campos);
		if (Object.keys(campos).length) {
			setErro(Object.values(campos).join(" "));
			window.scrollTo({ top: 0, behavior: "smooth" });
			return;
		}
		setBusy(true);
		setErro("");
		try {
			const resposta = await enviarApi(
				registro ? `/contratos/${registro.id}` : "/contratos",
				agreementWriteResponse,
				{
					method: registro ? "PUT" : "POST",
					body: {
						dados: { ...formulario, modalidade: "locacao", externo: false },
						versao: registro?.versao,
					},
				},
			);
			if (!resposta) return;
			router.push("/contratos?modalidade=locacao");
			router.refresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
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
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	const campoData = (campo: CampoData, rotulo: string) => (
		<label className="crm-field" key={campo}>
			<span>
				{rotulo} {aviso(campo)}
			</span>
			<input
				aria-invalid={!!invalidos[campo]}
				inputMode="numeric"
				placeholder="DD/MM/AAAA"
				maxLength={10}
				value={datas[campo] ?? dataBR(formulario[campo])}
				onChange={(evento) => mudarData(campo, evento.target.value)}
			/>
		</label>
	);
	const campoValor = (campo: CampoValor, rotulo: string) => (
		<label className="crm-field" key={campo}>
			<span>
				{rotulo} {aviso(campo)}
			</span>
			<input
				aria-invalid={!!invalidos[campo]}
				inputMode="numeric"
				placeholder="R$ 0,00"
				value={moeda(formulario[campo])}
				onChange={(evento) => mudar(campo, valorMoeda(evento.target.value))}
			/>
		</label>
	);
	const texto = (campo: CampoTexto, rotulo: string, linhas = 3) => (
		<label className="crm-field" key={campo}>
			<span>
				{rotulo} {aviso(campo)}
			</span>
			<textarea
				rows={linhas}
				maxLength={campo === "clausulas" ? 20000 : 2000}
				value={formulario[campo]}
				onChange={(evento) => mudar(campo, evento.target.value)}
			/>
		</label>
	);
	const pendencias = registro?.pendencias ?? [];
	return (
		<>
			<Link className="crm-secondary" href="/contratos?modalidade=locacao">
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
								<label className="crm-check">
									<input
										type="checkbox"
										checked={formulario.com_administracao}
										onChange={(evento) =>
											setFormulario((atual) => ({
												...atual,
												com_administracao: evento.target.checked,
											}))
										}
									/>
									Com administração
								</label>
							</header>
							<label className="crm-field">
								<span>Garantia {aviso("garantia")}</span>
								<select
									aria-invalid={!!invalidos.garantia}
									value={formulario.garantia}
									onChange={(evento) => trocarGarantia(evento.target.value)}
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
									value={formulario.titulo}
									onChange={(evento) => mudar("titulo", evento.target.value)}
								/>
							</label>
							<div className="crm-form-grid">
								<div>
									{aviso("imovel_id")}
									<SeletorBusca
										label="Imóvel"
										valor={formulario.imovel_id}
										opcoes={opcoes.imoveis
											.filter(
												(imovel) => !imovel.possui_contrato || imovel.id === formulario.imovel_id,
											)
											.map((imovel) => ({
												value: imovel.id,
												label: `${imovel.titulo ?? imovel.tipo_imovel} · ${imovel.codigo_referencia}`,
											}))}
										onChange={(id) => void selecionarImovel(id)}
									/>
								</div>
								<label className="crm-field">
									Destinação
									<input
										value={formulario.uso}
										maxLength={200}
										onChange={(evento) => mudar("uso", evento.target.value)}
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
							{GRUPOS.filter(
								([chave]) => chave !== "fiadores" || formulario.garantia === "fiador",
							).map(([grupo, titulo, rotulo]) => (
								<div className="crm-contract-group" key={grupo}>
									<div className="crm-phone-heading">
										<h3>
											{titulo} {aviso(grupo)}
										</h3>
										<button
											type="button"
											className="crm-secondary"
											disabled={formulario[grupo].length >= 10}
											onClick={() => mudar(grupo, [...formulario[grupo], pessoaVazia()])}
										>
											+ Adicionar {rotulo.toLowerCase()}
										</button>
									</div>
									{formulario[grupo].map((pessoa, posicao) => (
										<details key={posicao} className="crm-contract-person" open>
											<summary>{pessoa.nome || `${rotulo} ${String(posicao + 1)}`}</summary>
											<PessoaContrato
												pessoa={pessoa}
												rotulo={rotulo}
												prefixo={`${grupo}.${String(posicao)}`}
												invalidos={invalidos}
												contatos={opcoes.contatos}
												usados={usados}
												semEndereco={grupo === "locatarios"}
												onChange={(novo) => mudarPessoa(grupo, posicao, novo)}
											/>
											{pessoa.conjuge && (
												<>
													<h4>Cônjuge de {pessoa.nome || rotulo}</h4>
													<PessoaContrato
														pessoa={pessoa.conjuge}
														rotulo="Cônjuge"
														prefixo={`${grupo}.${String(posicao)}.conjuge`}
														invalidos={invalidos}
														contatos={opcoes.contatos}
														usados={usados}
														conjuge
														semEndereco
														onChange={(novo) =>
															mudarPessoa(grupo, posicao, { ...pessoa, conjuge: novo })
														}
													/>
												</>
											)}
											<button
												type="button"
												className="crm-text-button crm-contract-remove"
												onClick={() =>
													mudar(
														grupo,
														formulario[grupo].filter(
															(_, posicaoPessoa) => posicaoPessoa !== posicao,
														),
													)
												}
											>
												Remover {rotulo.toLowerCase()}
											</button>
										</details>
									))}
								</div>
							))}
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
								).map(([campo, rotulo]) => (
									<label key={campo} className="crm-private-switch">
										<input
											type="checkbox"
											checked={formulario[campo]}
											onChange={(evento) => mudar(campo, evento.target.checked)}
										/>
										{rotulo}
									</label>
								))}
							</div>
							<div className="crm-form-grid">
								{campoData("inicio", "Início")}
								{campoData("fim", "Término")}
								{campoValor("aluguel", "Aluguel mensal")}
								{!formulario.condominio_incluso && campoValor("condominio", "Condomínio")}
								{campoData("vencimento", "Primeiro vencimento")}
								<label className="crm-field">
									<span>Índice de reajuste {aviso("indice_reajuste")}</span>
									<select
										aria-invalid={!!invalidos.indice_reajuste}
										value={formulario.indice_reajuste}
										onChange={(evento) => mudar("indice_reajuste", evento.target.value)}
									>
										{INDICES.map((indice) => (
											<option key={indice}>{indice}</option>
										))}
									</select>
								</label>
								<label className="crm-field">
									<span>Forma de pagamento {aviso("pagamento")}</span>
									<select
										aria-invalid={!!invalidos.pagamento}
										value={formulario.pagamento}
										onChange={(evento) => mudar("pagamento", evento.target.value)}
									>
										<option value="">Selecione</option>
										{LEASE_PAYMENTS.map((pagamento) => (
											<option key={pagamento} value={pagamento}>
												{PAGAMENTOS[pagamento]}
											</option>
										))}
									</select>
								</label>
							</div>
							{texto("encargos", "Encargos e responsabilidades")}
							{formulario.garantia === "caucao" && campoValor("garantia_valor", "Valor da caução")}
							{texto("garantia_descricao", "Identificação e condições da garantia")}
						</section>
						<section className="crm-form-card">
							<header>
								<span>05</span>
								<h2>Condições e assinatura</h2>
							</header>
							{texto("clausulas", "Cláusulas e condições adicionais")}
							<div className="crm-form-grid">
								<label className="crm-field">
									<span>Cidade da assinatura {aviso("cidade_assinatura")}</span>
									<input
										aria-invalid={!!invalidos.cidade_assinatura}
										value={formulario.cidade_assinatura}
										maxLength={200}
										onChange={(evento) => mudar("cidade_assinatura", evento.target.value)}
									/>
								</label>
								{campoData("assinatura", "Data da assinatura")}
							</div>
							<h3>Testemunhas</h3>
							{formulario.testemunhas.map((testemunha, posicao) => (
								<div className="crm-form-grid" key={posicao}>
									{(
										[
											["nome", "Nome"],
											["cpf", "CPF"],
										] as const
									).map(([campo, rotulo]) => (
										<label className="crm-field" key={campo}>
											{rotulo} da testemunha {posicao + 1}
											<input
												value={testemunha[campo]}
												onChange={(evento) =>
													mudar(
														"testemunhas",
														formulario.testemunhas.map((existente, posicaoExistente) =>
															posicaoExistente === posicao ?
																{ ...existente, [campo]: evento.target.value }
															:	existente,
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
												formulario.testemunhas.filter(
													(_, posicaoTestemunha) => posicaoTestemunha !== posicao,
												),
											)
										}
									>
										Remover testemunha {posicao + 1}
									</button>
								</div>
							))}
							{formulario.testemunhas.length < 2 && (
								<button
									type="button"
									className="crm-secondary"
									onClick={() =>
										mudar("testemunhas", [...formulario.testemunhas, { nome: "", cpf: "" }])
									}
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
						{registro && gestor ?
							pendencias.length ?
								<details open>
									<summary>Pendências para gerar</summary>
									<ul>
										{pendencias.map((pendencia, posicao) => (
											<li key={posicao}>{pendencia}</li>
										))}
									</ul>
								</details>
							:	<div className="crm-contract-downloads">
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

						:	<p className="crm-muted">
								{gestor ?
									"Salve o contrato para gerar o Word e o PDF."
								:	"Downloads disponíveis para Administrador/Gerente."}
							</p>
						}
					</section>
					<section className="crm-sheet">
						<h2>Contrato externo</h2>
						<p className="crm-muted">
							Anexe uma versão concluída fora do CRM. PDF ou Word, até 10 MB.
						</p>
						<label className="crm-secondary crm-file-button">
							Selecionar arquivo
							<input
								type="file"
								accept=".pdf,.docx"
								disabled={!registro || busy}
								onChange={(evento) => {
									const arquivo = evento.target.files?.[0];
									if (
										arquivo &&
										(arquivo.size > 10485760 || !/\.(pdf|docx)$/i.test(arquivo.name))
									) {
										setErro("Envie PDF ou DOCX de até 10 MB.");
										return;
									}
									setArquivo(arquivo ?? null);
								}}
							/>
						</label>
						{!registro && <p className="crm-muted">Salve o contrato para anexar.</p>}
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
							{registro?.arquivos.map((arquivo) => (
								<li key={arquivo.id}>
									<span>
										{arquivo.nome}
										<small> Versão {arquivo.versao}</small>
									</span>
									{gestor && (
										<a href={`/api/contratos/${registro.id}/documentos/${arquivo.id}`} download>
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
							{registro.versoes.map((versao) => (
								<div className="crm-contract-version" key={versao.versao}>
									<p>
										Versão {versao.versao} ·{" "}
										{new Date(versao.criado_em).toLocaleDateString("pt-BR")}
									</p>
									{gestor && !versao.externo && (
										<>
											<a
												href={`/api/contratos/${registro.id}/baixar/docx?versao=${String(versao.versao)}`}
												download
												aria-label={`Word da versão ${String(versao.versao)}`}
											>
												Word
											</a>
											<Link
												href={`/contratos/${registro.id}/visualizar?versao=${String(versao.versao)}`}
												target="_blank"
												rel="noopener noreferrer"
												aria-label={`PDF da versão ${String(versao.versao)}`}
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
