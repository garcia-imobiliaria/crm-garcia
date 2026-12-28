"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
	AGREEMENT_SIGNING_CITY,
	agreementDetailResponse,
	agreementDocumentResponse,
	agreementWriteResponse,
	contactDetailResponse,
	contactSpouseResponse,
	LEASE_PAYMENTS,
	propertyDetailResponse,
} from "@crm/shared";

import { enviarApi, enviarArquivo, ErroApi } from "@/lib/api-client";
import {
	dataBR,
	dataISO,
	hoje,
	indiceEscolhido,
	INDICES,
	mascaraData,
	moeda,
	pessoaDoContato,
	pessoaVazia,
	somarMeses,
	validarLocacao,
	valorMoeda,
} from "@/lib/contrato";
import { pagamentoNoMes } from "@/lib/contratos-painel";
import { useAvisoDeSaida } from "@/lib/saida";

import AvisoErroContrato from "./AvisoErroContrato";
import ExplicacaoIndice from "./ExplicacaoIndice";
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
	const dados = inicial?.dados;
	// Locação externa: os dados completos, quando já gravados, ou o que veio do sistema de origem.
	if (dados?.externo && dados.modalidade === "locacao") {
		const base = iniciar(config, versao);
		const completo = "garantia" in dados;
		const garantia =
			completo ?
				dados.garantia
			:	((["fiador", "seguro", "caucao"] as const).find(
					(opcao) => opcao === dados.gestao?.garantia,
				) ?? "");
		return {
			...base,
			...(completo ? { ...dados, indice_reajuste: indiceEscolhido(dados.indice_reajuste) } : {}),
			administracao_valor: dados.administracao_valor,
			titulo: dados.titulo,
			imovel_id: dados.imovel_id,
			locadores: dados.locadores.map((pessoa) => ({ ...pessoaVazia(), ...pessoa })),
			locatarios: dados.locatarios.map((pessoa) => ({ ...pessoaVazia(), ...pessoa })),
			aluguel: dados.aluguel,
			inicio: dados.inicio,
			fim: dados.fim,
			garantia,
			uso: completo ? dados.uso : dados.gestao?.uso || base.uso,
			dia_pagamento:
				dados.dia_pagamento ??
				dados.gestao?.dia_pagamento ??
				Number((dados.gestao?.vencimento || dados.inicio).slice(-2)),
			vencimento:
				completo ? dados.vencimento : dados.gestao?.vencimento || somarMeses(dados.inicio, 1),
			com_administracao: !!dados.com_administracao,
			clausula_garantia:
				completo ? dados.clausula_garantia
				: garantia ? config[CHAVE_CLAUSULA[garantia]]
				: "",
		};
	}
	const salvo = dados && !dados.externo && dados.modalidade === "locacao" ? dados : undefined;
	if (salvo)
		return {
			...salvo,
			indice_reajuste: indiceEscolhido(salvo.indice_reajuste),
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
		indice_reajuste: indiceEscolhido(config.indice_reajuste),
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
 * O que está na tela, para saber se há algo por salvar. A data ainda incompleta conta.
 *
 * @param formulario - Dados do formulário.
 * @param datas - Datas como foram digitadas.
 *
 * @returns O retrato, para comparar.
 */
function retratoDe(formulario: Estado, datas: Partial<Record<CampoData, string>>): string {
	return JSON.stringify([
		formulario,
		(["inicio", "fim", "vencimento", "assinatura"] as const).map(
			(campo) => datas[campo] ?? dataBR(formulario[campo]),
		),
	]);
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
 * @param props.externo - Rental signed outside the CRM: the file goes with the data.
 * @param props.enderecoInicial - Property address when the contract has none yet.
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
	const [formulario, setFormulario] = useState<Estado>(() => {
			const estado = iniciar(config.dados, config.versao, inicial);
			return { ...estado, endereco_imovel: estado.endereco_imovel || enderecoInicial || "" };
		}),
		[registro, setRegistro] = useState(inicial),
		[gravado, setGravado] = useState(() => retratoDe(formulario, {})),
		[erro, setTextoErro] = useState(""),
		[existente, setExistente] = useState<ErroApi["contratoExistente"]>(),
		[salvo, setSalvo] = useState(false),
		[mensagem, setMensagem] = useState(""),
		[busy, setBusy] = useState(false),
		[carregandoImovel, setCarregandoImovel] = useState(false),
		[invalidos, setInvalidos] = useState<Record<string, string>>({}),
		[datas, setDatas] = useState<Partial<Record<CampoData, string>>>({}),
		[arquivo, setArquivo] = useState<File | null>(null);
	const fimManual = useRef(!!inicial),
		seqImovel = useRef(0),
		vencimentoManual = useRef(!!inicial);
	const setErro = (mensagemErro: string, contrato?: ErroApi["contratoExistente"]) => {
		setTextoErro(mensagemErro);
		setExistente(contrato);
	};
	// O id do contrato novo nasce no formulário: repetir o envio não cria outro.
	const idNovo = useRef<string>(undefined);
	const alterado = retratoDe(formulario, datas) !== gravado;
	useAvisoDeSaida((alterado || !!arquivo) && !salvo);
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
		setCarregandoImovel(true);
		setErro("");
		try {
			const resposta = await enviarApi(`/imoveis/${id}`, propertyDetailResponse, { method: "GET" });
			if (!resposta || seq !== seqImovel.current) return;
			const imovel = resposta.dados;
			// Os proprietários do imóvel (com cônjuge) entram como locadores.
			const proprietarios = await Promise.all(
				(imovel.proprietarios ?? []).map(async (proprietario) => {
					const contato = await enviarApi(`/contatos/${proprietario.id}`, contactDetailResponse, {
						method: "GET",
					});
					if (!contato) throw new Error("Não foi possível carregar o proprietário.");
					const pessoa = pessoaDoContato(contato.dados);
					const vinculo = await enviarApi(
						`/contatos/${proprietario.id}/conjuges`,
						contactSpouseResponse,
						{ method: "GET" },
					);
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
				[...formulario.locatarios, ...formulario.fiadores]
					.flatMap((pessoa) => [pessoa.contato_id, pessoa.conjuge?.contato_id])
					.filter(Boolean),
			);
			if (
				proprietarios.some(
					(pessoa) =>
						ocupados.has(pessoa.contato_id) ||
						(pessoa.conjuge && ocupados.has(pessoa.conjuge.contato_id)),
				)
			)
				throw new Error(
					"O proprietário ou cônjuge já está selecionado em outro papel. Revise os participantes.",
				);
			setFormulario((atual) => ({
				...atual,
				...(proprietarios.length ? { locadores: proprietarios } : {}),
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
			setMensagem(
				"Endereço, valores e proprietários disponíveis preenchidos. Confira os participantes.",
			);
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			if (seq === seqImovel.current) {
				setBusy(false);
				setCarregandoImovel(false);
			}
		}
	}
	function mudarData(campo: CampoData, texto: string) {
		const valor = mascaraData(texto),
			iso = dataISO(valor);
		setDatas((atual) => ({ ...atual, [campo]: valor }));
		if (campo === "fim") fimManual.current = true;
		if (campo === "vencimento") vencimentoManual.current = true;
		setFormulario((atual) => ({
			...atual,
			[campo]: iso,
			// O primeiro vencimento cai no mês seguinte ao início, no dia de pagamento.
			...(campo === "inicio" && iso ?
				{
					vencimento: pagamentoNoMes(
						vencimentoManual.current ?
							(atual.dia_pagamento ?? Number(iso.slice(-2)))
						:	Number(iso.slice(-2)),
						somarMeses(iso, 1).slice(0, 7),
					),
					dia_pagamento: vencimentoManual.current ? atual.dia_pagamento : Number(iso.slice(-2)),
				}
			:	{}),
			...(campo === "inicio" && iso && !fimManual.current ?
				{ fim: somarMeses(iso, config.dados.prazo_meses) }
			:	{}),
		}));
		if (campo === "inicio" && iso && !fimManual.current)
			setDatas((atual) => ({ ...atual, fim: dataBR(somarMeses(iso, config.dados.prazo_meses)) }));
		if (campo === "inicio" && iso && !vencimentoManual.current)
			setDatas((atual) => ({ ...atual, vencimento: dataBR(somarMeses(iso, 1)) }));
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
	function mostrarErro(mensagemErro: string, contrato?: ErroApi["contratoExistente"]) {
		setErro(mensagemErro, contrato);
		window.scrollTo({ top: 0, behavior: "smooth" });
	}
	async function gravar(): Promise<string> {
		const dados = { ...formulario, modalidade: "locacao", externo };
		const editar = (id: string, versao: number | undefined) =>
			enviarApi(`/contratos/${id}`, agreementWriteResponse, {
				method: "PUT",
				body: { dados, versao },
			});
		let resposta;
		if (registro) resposta = await editar(registro.id, registro.versao);
		else {
			idNovo.current ??= crypto.randomUUID();
			resposta = await enviarApi("/contratos", agreementWriteResponse, {
				body: { id: idNovo.current, dados },
			});
			// O envio anterior chegou a gravar: o que está na tela pode ter mudado desde então.
			if (resposta?.repetido) resposta = await editar(idNovo.current, 1);
		}
		if (!resposta) throw new Error("A API não devolveu o contrato salvo.");
		const { id } = resposta.dados;
		// O formulário passa a ser o do contrato gravado, com os contatos que ele criou: se o arquivo
		// não for, a próxima tentativa edita as mesmas pessoas.
		const detalhe = await enviarApi(`/contratos/${id}`, agreementDetailResponse, { method: "GET" });
		if (detalhe) {
			const estado = iniciar(config.dados, config.versao, detalhe.dados);
			setRegistro(detalhe.dados);
			setFormulario(estado);
			setDatas({});
			setGravado(retratoDe(estado, {}));
		}
		return id;
	}
	async function salvar() {
		const campos = validarLocacao(formulario, externo, registro?.dados);
		if (externo && !registro && !arquivo) campos.arquivo = "Selecione o arquivo do contrato.";
		setInvalidos(campos);
		if (Object.keys(campos).length) {
			mostrarErro(Object.values(campos).join(" "));
			return;
		}
		setBusy(true);
		setErro("");
		try {
			// Só falta o arquivo de uma tentativa anterior: o contrato já está gravado como na tela.
			const id = registro && arquivo && !alterado ? registro.id : await gravar();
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
			router.push(`/contratos?modalidade=locacao&contrato=${id}&salvo=1`);
			router.refresh();
		} catch (falha) {
			const recusa = falha instanceof ErroApi ? falha : undefined;
			setInvalidos(recusa?.campos ?? {});
			mostrarErro(mensagemDeErro(falha), recusa?.contratoExistente);
			setBusy(false);
		}
	}
	async function anexar() {
		if (!arquivo || !registro) return;
		setBusy(true);
		setErro("");
		try {
			await enviarArquivo(
				`/contratos/${registro.id}/documentos`,
				agreementDocumentResponse,
				arquivo,
			);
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
		<div className="crm-field" key={campo}>
			<span>
				<label htmlFor={`contrato-data-${campo}`}>
					{rotulo} {aviso(campo)}
				</label>
				{campo === "inicio" && (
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
				id={`contrato-data-${campo}`}
				aria-label={rotulo}
				aria-invalid={!!invalidos[campo]}
				inputMode="numeric"
				placeholder="DD/MM/AAAA"
				maxLength={10}
				value={datas[campo] ?? dataBR(formulario[campo])}
				onChange={(evento) => mudarData(campo, evento.target.value)}
			/>
		</div>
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
			<AvisoErroContrato erro={erro} existente={existente} />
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
								<label className="crm-field">
									Administração (R$)
									<input
										aria-label="Administração (R$)"
										inputMode="numeric"
										value={moeda(
											formulario.administracao_valor ??
												registro?.dados.gestao?.administracao_valor ??
												String(
													(Number(formulario.aluguel || 0) *
														Number(registro?.dados.gestao?.administracao_percentual ?? 10)) /
														100,
												),
										)}
										onChange={(evento) =>
											mudar("administracao_valor", valorMoeda(evento.target.value) || null)
										}
									/>
									<small>
										Referência: {registro?.dados.gestao?.administracao_percentual ?? "10"}%
									</small>
								</label>
								{!formulario.condominio_incluso && campoValor("condominio", "Condomínio")}
								<label className="crm-field">
									Dia de pagamento
									<input
										type="number"
										min={1}
										max={31}
										step={1}
										value={formulario.dia_pagamento ?? ""}
										aria-invalid={!!invalidos.dia_pagamento}
										onChange={(evento) => {
											vencimentoManual.current = true;
											const dia = evento.target.value === "" ? 0 : Number(evento.target.value);
											setFormulario((atual) => ({
												...atual,
												dia_pagamento: dia,
												vencimento: pagamentoNoMes(dia, somarMeses(atual.inicio, 1).slice(0, 7)),
											}));
										}}
									/>
									{invalidos.dia_pagamento && (
										<small className="crm-field-error">! {invalidos.dia_pagamento}</small>
									)}
								</label>
								<div>
									<label className="crm-field">
										<span>Índice de reajuste {aviso("indice_reajuste")}</span>
										<select
											aria-invalid={!!invalidos.indice_reajuste}
											aria-describedby="contrato-explicacao-indice"
											value={formulario.indice_reajuste}
											onChange={(evento) => mudar("indice_reajuste", evento.target.value)}
										>
											{!formulario.indice_reajuste && <option value="">Selecione</option>}
											{INDICES.map((indice) => (
												<option key={indice}>{indice}</option>
											))}
										</select>
									</label>
									{/* O CRM não gera o documento de um contrato externo. */}
									{!externo && (
										<ExplicacaoIndice
											id="contrato-explicacao-indice"
											indice={formulario.indice_reajuste}
										/>
									)}
								</div>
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
							<label className="crm-private-switch">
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
											<span>
												{rotulo} da testemunha {posicao + 1}{" "}
												{aviso(`testemunhas.${String(posicao)}.${campo}`)}
											</span>
											<input
												aria-invalid={!!invalidos[`testemunhas.${String(posicao)}.${campo}`]}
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
						<span>Salvar alterações cria uma nova versão do contrato.</span>
						<button className="crm-primary" disabled={busy} onClick={() => void salvar()}>
							{carregandoImovel ?
								"Carregando o imóvel…"
							: busy ?
								"Processando…"
							:	"Salvar contrato"}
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
						{registro && !externo && pendencias.length > 0 && (
							<details open>
								<summary>Pendências para gerar</summary>
								<ul>
									{pendencias.map((pendencia, posicao) => (
										<li key={posicao}>{pendencia}</li>
									))}
								</ul>
							</details>
						)}
						{registro && gestor && !externo ?
							pendencias.length === 0 && (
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
						:	<p className="crm-muted">
								{gestor ?
									externo ?
										"O arquivo externo será preservado junto aos dados do contrato."
									:	"Salve o contrato para gerar o Word e o PDF."
								:	"O download é feito pela gestão."}
							</p>
						}
					</section>
					<section className="crm-sheet">
						<h2>{externo ? "Contrato externo" : "Contrato assinado"}</h2>
						<p className="crm-muted">
							{externo ?
								"Anexe uma versão concluída fora do CRM. PDF ou Word, até 10 MB."
							:	"Anexe o contrato já assinado. PDF ou Word, até 10 MB."}
						</p>
						<label className="crm-secondary crm-file-button">
							{externo ? "Selecionar contrato (PDF ou Word)" : "Selecionar arquivo"}
							<input
								type="file"
								accept=".pdf,.docx"
								disabled={(!registro && !externo) || busy}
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
							{registro?.documentos.map((arquivo) => (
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
