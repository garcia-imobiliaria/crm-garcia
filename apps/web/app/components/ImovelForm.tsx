"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";

import {
	archiveWriteResponse,
	createdIdResponse,
	propertyCreatedResponse,
	propertyWriteResponse,
} from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { rotuloDoTipo } from "@/lib/apresentacao-imovel";
import { OPCOES_CAMPOS } from "@/lib/campos-imovel";
import { FINALIDADES } from "@/lib/finalidades";
import { mudancaDePrecoNoSite, precoNoSite } from "@/lib/publicacao";
import { useAvisoDeSaida } from "@/lib/saida";

import CaracteristicasCampos, { incompatibilidadesCaracteristicas } from "./CaracteristicasCampos";
import EnderecoCampos from "./EnderecoCampos";
import GeocodificacaoEndereco from "./GeocodificacaoEndereco";
import LocalizacaoImovel from "./LocalizacaoImovel";
import { dadosDaResposta, mensagemDeErro } from "./tipos";
import VinculosContatos from "./VinculosContatos";

import type { InputHTMLAttributes, SubmitEvent } from "react";

import type {
	CatalogoCaracteristicas,
	DadosComplementaresForm,
	ImovelCompleto,
	OpcoesVinculos,
	RegistroArquivo,
	VinculoProprietario,
} from "./tipos";

/** Estado do formulário: textos e valores monetários como string, para edição. */
interface DadosForm {
	titulo: string;
	descricao: string;
	logradouro: string;
	numero: string;
	complemento: string;
	bairro: string;
	cidade: string;
	estado: string;
	cep: string;
	nome_condominio: string;
	numero_apartamento: string;
	latitude: string;
	longitude: string;
	mobiliado: boolean;
	aceita_pet: boolean;
	publicado_site: boolean;
	mostrar_valor_site: boolean;
	publicar_portais: boolean;
	visivel_corretores: boolean;
	tem_placa: boolean;
	tipo_imovel: string;
	finalidade: string;
	status: string;
	situacao: string;
	em_condominio: boolean | null;
	caracteristicas: string[];
	proprietarios: VinculoProprietario[];
	dados_complementares: DadosComplementaresForm;
}
type Payload = Record<string, unknown> & { dados_complementares: Record<string, unknown> };
interface EventoForm {
	data_evento: string;
	origem: string;
	imovel_id: string;
}
const textos = [
	"titulo",
	"descricao",
	"logradouro",
	"numero",
	"complemento",
	"bairro",
	"cidade",
	"estado",
	"cep",
	"nome_condominio",
	"numero_apartamento",
];
const numeros = [
	"andar",
	"ano_construcao",
	"quartos",
	"suites",
	"banheiros",
	"vagas_garagem",
	"area_util",
	"area_total",
	"area_terreno",
	"latitude",
	"longitude",
];
const moedas = [
	"valor_venda",
	"valor_aluguel",
	"valor_temporada",
	"valor_condominio",
	"valor_iptu",
];
const bools = [
	"mobiliado",
	"aceita_pet",
	"visivel_corretores",
	"publicado_site",
	"publicar_portais",
	"tem_placa",
	"exclusividade_captacao",
	"exclusividade_venda",
];
const numeroExtra = [
	"lavabos",
	"quintais",
	"salas",
	"cozinhas",
	"varandas",
	"terracos",
	"areas_servico",
	"dependencias",
	"area_construida",
	"taxas_extras",
];
const monetario = (valor: unknown) =>
	valor === null || valor === undefined || valor === "" ?
		""
	:	Number(valor).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function iniciar(imovel: Partial<ImovelCompleto>, padrao = false): DadosForm {
	const campos: Record<string, unknown> = imovel;
	return {
		...Object.fromEntries(textos.map((campo) => [campo, campos[campo] ?? ""])),
		...Object.fromEntries(numeros.map((campo) => [campo, campos[campo] ?? ""])),
		...Object.fromEntries(moedas.map((campo) => [campo, monetario(campos[campo])])),
		...Object.fromEntries(bools.map((campo) => [campo, campos[campo] ?? false])),
		// Sem escolha, o site mostra o preço.
		mostrar_valor_site: imovel.mostrar_valor_site ?? true,
		tipo_imovel: imovel.tipo_imovel || "apartamento",
		finalidade: imovel.finalidade || "venda",
		status: imovel.ativo === false ? "inativo" : imovel.status || "disponivel",
		situacao: imovel.situacao ?? (padrao ? "pronto" : ""),
		em_condominio: imovel.em_condominio ?? null,
		caracteristicas: imovel.caracteristicas ?? [],
		proprietarios: (imovel.proprietarios ?? []).map((proprietario) => ({
			id: proprietario.id,
			percentual: proprietario.percentual == null ? null : Number(proprietario.percentual),
		})),
		dados_complementares: {
			...(padrao ? { uso: "residencial" } : {}),
			...imovel.dados_complementares,
		},
	} as DadosForm;
}
function normalizar(dados: DadosForm): Payload {
	const bruto: Record<string, unknown> = { ...dados };
	return {
		...dados,
		...Object.fromEntries(
			numeros.map((campo) => [campo, bruto[campo] === "" ? null : Number(bruto[campo])]),
		),
		...Object.fromEntries(
			moedas.map((campo) => [
				campo,
				bruto[campo] === "" ?
					null
				:	Number(String(bruto[campo]).replaceAll(".", "").replace(",", ".")),
			]),
		),
		situacao: dados.situacao === "" ? null : dados.situacao,
		dados_complementares: Object.fromEntries(
			Object.entries(dados.dados_complementares).map(([chave, valor]) => [
				chave,
				valor === "" ? null
				: numeroExtra.includes(chave) ? Number(valor)
				: valor,
			]),
		),
	};
}

/**
 * Create and edit form of a property, also used to register and edit archive events.
 *
 * @param props - Component props.
 * @param props.imovelId - ID of the property being edited; absent when creating.
 * @param props.valoresIniciais - Initial field values.
 * @param props.catalogo - Feature catalog.
 * @param props.solicitarAprovacao - Whether saving becomes an edit request.
 * @param props.opcoes - Contacts and properties for the link pickers.
 * @param props.registroArquivo - Archive event being edited.
 * @param props.arquivoInicial - Whether the form starts as an archive registration.
 * @param props.origemArquivo - Archive event the new property is created from.
 *
 * @returns The rendered element.
 */
export default function ImovelForm({
	imovelId,
	valoresIniciais = {},
	catalogo,
	solicitarAprovacao = false,
	opcoes = {},
	registroArquivo = null,
	arquivoInicial = false,
	origemArquivo = null,
}: {
	imovelId?: string;
	valoresIniciais?: Partial<ImovelCompleto>;
	catalogo: CatalogoCaracteristicas;
	solicitarAprovacao?: boolean;
	opcoes?: OpcoesVinculos;
	registroArquivo?: RegistroArquivo | null;
	arquivoInicial?: boolean;
	origemArquivo?: string | null;
}) {
	const router = useRouter(),
		[dados, setDados] = useState(() => iniciar(valoresIniciais, !imovelId && !registroArquivo)),
		[originais] = useState(() => iniciar(valoresIniciais, !imovelId && !registroArquivo)),
		[arquivo, setArquivo] = useState(!!registroArquivo || arquivoInicial),
		[eventoOriginal] = useState<EventoForm>({
			data_evento: registroArquivo?.data_evento.slice(0, 10) || "",
			origem: registroArquivo?.origem || "imobiliaria",
			imovel_id: registroArquivo?.imovel_id || "",
		}),
		[eventoArquivo, setEventoArquivo] = useState(eventoOriginal),
		[erro, setErro] = useState(""),
		[enviando, setEnviando] = useState(false),
		[proximo, setProximo] = useState(""),
		[geoBusy, setGeoBusy] = useState(false);
	const idNovo = useRef<string>(undefined);
	useAvisoDeSaida(
		JSON.stringify([dados, eventoArquivo]) !== JSON.stringify([originais, eventoOriginal]),
	);
	const atualizarEndereco = useCallback(
		(atualizar: (atual: DadosForm) => DadosForm) => setDados(atualizar),
		[],
	);
	const registro: Record<string, unknown> = { ...dados },
		complementos = dados.dados_complementares,
		terreno = /terreno|lote/i.test(dados.tipo_imovel),
		comercial =
			complementos.uso?.includes("comercial") || /comercial|galpao|loja/.test(dados.tipo_imovel),
		selecionadas = dados.finalidade.split("_"),
		incomp = incompatibilidadesCaracteristicas(catalogo, dados);
	const set = (campo: string, valor: unknown) =>
			setDados((atual) => ({ ...atual, [campo]: valor })),
		extra = (campo: string, valor: unknown) =>
			setDados((atual) => ({
				...atual,
				dados_complementares: { ...atual.dados_complementares, [campo]: valor },
			}));
	function campo(
		chave: string,
		rotulo: string,
		tipo = "text",
		complementar = false,
		props: InputHTMLAttributes<HTMLInputElement> = {},
	) {
		const valor = (complementar ? complementos : registro)[chave];
		return (
			<label className="crm-field" key={chave}>
				<span>{rotulo}</span>
				<input
					type={tipo}
					min={tipo === "number" ? 0 : undefined}
					step={tipo === "number" ? "any" : undefined}
					value={String(valor ?? "")}
					onChange={(evento) => (complementar ? extra : set)(chave, evento.target.value)}
					{...props}
				/>
			</label>
		);
	}
	function select(campo: string, rotulo: string, opcoes: string[][], complementar = false) {
		return (
			<label className="crm-field" key={campo}>
				<span>{rotulo}</span>
				<select
					value={String((complementar ? complementos : registro)[campo] ?? "")}
					onChange={(evento) =>
						(complementar ? extra : set)(
							campo,
							evento.target.value ||
								(["tipo_imovel", "status"].includes(campo) ?
									(complementar ? complementos : registro)[campo]
								:	null),
						)
					}
				>
					{!["tipo_imovel", "status"].includes(campo) && <option value="">Não informado</option>}
					{opcoes.map(([valor, label]) => (
						<option key={valor} value={valor}>
							{label}
						</option>
					))}
				</select>
			</label>
		);
	}
	function toggle(campo: string, rotulo: string, complementar = false) {
		return (
			<div className="crm-toggle-row crm-compact-toggle" key={campo}>
				<span>{rotulo}</span>
				<input
					aria-label={rotulo}
					type="checkbox"
					role="switch"
					checked={!!(complementar ? complementos : registro)[campo]}
					onChange={(evento) => (complementar ? extra : set)(campo, evento.target.checked)}
				/>
			</div>
		);
	}
	function togglePreco(finalidade: "venda" | "aluguel", rotulo: string) {
		return (
			<div className="crm-toggle-row crm-compact-toggle" key={finalidade}>
				<span>{rotulo}</span>
				<input
					aria-label={rotulo}
					type="checkbox"
					role="switch"
					checked={precoNoSite(dados, finalidade)}
					onChange={(evento) => {
						const mudanca = mudancaDePrecoNoSite(dados, finalidade, evento.target.checked);
						setDados((atual) => ({
							...atual,
							mostrar_valor_site: mudanca.mostrar_valor_site ?? atual.mostrar_valor_site,
							dados_complementares: {
								...atual.dados_complementares,
								...mudanca.dados_complementares,
							},
						}));
					}}
				/>
			</div>
		);
	}
	function dinheiro(campo: string, rotulo: string) {
		return (
			<label className="crm-field" key={campo}>
				<span>{rotulo}</span>
				<div className="crm-money-input">
					<span>R$</span>
					<input
						inputMode="numeric"
						maxLength={20}
						value={String(registro[campo] ?? "")}
						onChange={(evento) => {
							const dig = evento.target.value.replaceAll(/\D/g, "");
							set(campo, dig ? monetario(Number(dig) / 100) : "");
						}}
					/>
				</div>
			</label>
		);
	}
	async function salvar(evento: SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		if (geoBusy) {
			setErro("Aguarde a busca de coordenadas terminar.");
			return;
		}
		setErro("");
		if (incomp.length) {
			setErro("Revise as características incompatíveis antes de salvar.");
			return;
		}
		if (!dados.finalidade) {
			setErro("Selecione uma modalidade de negócio.");
			return;
		}
		if ((dados.latitude === "") !== (dados.longitude === "")) {
			setErro("Informe as duas coordenadas, ou limpe ambas.");
			return;
		}
		setEnviando(true);
		try {
			const novos = normalizar(dados),
				antes = normalizar(originais);
			const payload: Record<string, unknown> =
				imovelId ?
					Object.fromEntries(
						Object.entries(novos).filter(
							([campo, valor]) => JSON.stringify(valor) !== JSON.stringify(antes[campo]),
						),
					)
				:	novos;
			if (solicitarAprovacao && payload.dados_complementares)
				payload.dados_complementares = Object.fromEntries(
					Object.entries(payload.dados_complementares as Record<string, unknown>).filter(
						([campo, valor]) =>
							JSON.stringify(valor) !== JSON.stringify(antes.dados_complementares[campo]),
					),
				);
			if (origemArquivo) {
				const resposta = await enviarApi(`/arquivo/${origemArquivo}/reabrir`, createdIdResponse, {
					method: "POST",
					body: { dados: novos },
				});
				router.push(`/imovel/${dadosDaResposta(resposta).id}`);
			} else if (arquivo) {
				await enviarApi(
					registroArquivo ? `/arquivo/${registroArquivo.id}` : "/arquivo",
					archiveWriteResponse,
					{
						method: registroArquivo ? "PUT" : "POST",
						body: { dados: novos, ...eventoArquivo },
					},
				);
				router.push("/arquivo");
			} else {
				if (!Object.keys(payload).length) throw new Error("Nenhuma alteração para salvar.");
				if (imovelId) {
					const resposta = await enviarApi(`/imoveis/${imovelId}`, propertyWriteResponse, {
						method: "PUT",
						body: payload,
					});
					router.push(
						resposta && "pendente" in resposta ?
							"/solicitacoes-edicao?enviado=1"
						:	`/imovel/${imovelId}`,
					);
				} else {
					idNovo.current ??= crypto.randomUUID();
					const resposta = await enviarApi("/imoveis", propertyCreatedResponse, {
						body: { ...payload, id: idNovo.current },
					});
					const criado = dadosDaResposta(resposta).id,
						area = new URLSearchParams(location.search).get("area");
					// Um envio anterior já tinha gravado, talvez com outros dados: vale o que está na tela.
					if (resposta?.repetido)
						await enviarApi(`/imoveis/${criado}`, propertyWriteResponse, {
							method: "PUT",
							body: payload,
						});
					if (area && /^[a-f0-9-]{36}$/i.test(area)) {
						router.push(`/mapeamento/${area}/editar?imovel=${criado}`);
					} else router.push(`/imovel/${criado}`);
				}
			}
			router.refresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
			// Só no erro: depois de salvar, o botão espera a próxima página abrir.
			setEnviando(false);
		}
	}
	function adicionarProximo() {
		const nome = proximo.trim();
		if (
			nome &&
			!(complementos.proximidades ?? []).some(
				(item) => item.toLocaleLowerCase() === nome.toLocaleLowerCase(),
			) &&
			(complementos.proximidades ?? []).length < 30
		)
			extra("proximidades", [...(complementos.proximidades ?? []), nome]);
		setProximo("");
	}
	const tipos = [
		...new Set([
			"apartamento",
			"casa",
			"Casa de Condomínio",
			"flat",
			"kitnet",
			"terreno",
			"sala_comercial",
			"galpao",
			"loja",
			"rural",
			dados.tipo_imovel,
			...catalogo.tipos.map((tipo) => tipo.valor),
		]),
	];
	return (
		<form className="crm-property-form" onSubmit={salvar}>
			{solicitarAprovacao && (
				<p className="crm-notice">As alterações serão enviadas para aprovação da gestão.</p>
			)}
			<section className="crm-form-card">
				<header>
					<span>01</span>
					<div>
						<h2>Tipo de cadastro e endereço</h2>
					</div>
				</header>
				<select
					className="crm-record-kind"
					aria-label="Tipo de cadastro"
					disabled={!!imovelId || !!registroArquivo || !!origemArquivo}
					value={arquivo ? "sim" : "nao"}
					onChange={(evento) => setArquivo(evento.target.value === "sim")}
				>
					<option value="nao">Novo imóvel</option>
					<option value="sim">Imóvel para arquivo</option>
				</select>
				{arquivo && (
					<div className="crm-form-grid">
						<label className="crm-field">
							Data do evento
							<input
								type="date"
								required
								value={eventoArquivo.data_evento}
								onChange={(evento) =>
									setEventoArquivo((atual) => ({ ...atual, data_evento: evento.target.value }))
								}
							/>
						</label>
						<label className="crm-field">
							Origem
							<select
								value={eventoArquivo.origem}
								onChange={(evento) =>
									setEventoArquivo((atual) => ({ ...atual, origem: evento.target.value }))
								}
							>
								<option value="imobiliaria">Nossa imobiliária</option>
								<option value="concorrente">Concorrente</option>
								<option value="externo">Corretor externo</option>
							</select>
						</label>
						<label className="crm-field">
							Vincular ao imóvel (opcional)
							<select
								value={eventoArquivo.imovel_id}
								onChange={(evento) =>
									setEventoArquivo((atual) => ({ ...atual, imovel_id: evento.target.value }))
								}
							>
								<option value="">Sem vínculo</option>
								{(opcoes.imoveis ?? []).map((imovel) => (
									<option key={imovel.id} value={imovel.id}>
										{imovel.titulo || imovel.tipo_imovel} · cód. {imovel.codigo_referencia}
									</option>
								))}
							</select>
						</label>
					</div>
				)}
				<EnderecoCampos valor={dados} setValor={atualizarEndereco} obrigatorio={!arquivo} />
				<GeocodificacaoEndereco
					imovel={dados}
					onBusy={setGeoBusy}
					onChange={(ponto) =>
						setDados((atual) => ({
							...atual,
							latitude: ponto.lat.toFixed(7),
							longitude: ponto.lng.toFixed(7),
						}))
					}
				/>
				<LocalizacaoImovel
					imovel={dados}
					editar
					onChange={(ponto) =>
						setDados((atual) => ({
							...atual,
							latitude: ponto.lat.toFixed(7),
							longitude: ponto.lng.toFixed(7),
						}))
					}
				/>
				<details>
					<summary>Coordenadas manuais</summary>
					<div className="crm-form-grid">
						{campo("latitude", "Latitude", "number", false, {
							min: -90,
							max: 90,
							step: "0.0000001",
						})}
						{campo("longitude", "Longitude", "number", false, {
							min: -180,
							max: 180,
							step: "0.0000001",
						})}
					</div>
					<button
						type="button"
						className="crm-text-button"
						onClick={() => setDados((atual) => ({ ...atual, latitude: "", longitude: "" }))}
					>
						Limpar coordenadas
					</button>
				</details>
			</section>
			<section className="crm-form-card">
				<header>
					<span>02</span>
					<div>
						<h2>Dados gerais</h2>
					</div>
				</header>
				<div className="crm-form-grid crm-general-grid">
					{select("uso", "Finalidade", OPCOES_CAMPOS.uso, true)}
					{select(
						"tipo_imovel",
						"Tipo",
						tipos.map((tipo) => [tipo, rotuloDoTipo(tipo)]),
					)}
					{select("situacao", "Etapa da construção", OPCOES_CAMPOS.situacao)}
					{select(
						"status",
						"Status",
						OPCOES_CAMPOS.status.filter(
							([valor]) =>
								arquivo ||
								!imovelId ||
								!["vendido", "alugado"].includes(valor) ||
								valor === originais.status,
						),
					)}
				</div>
				<div className="crm-form-toggles">
					{toggle("alto_padrao", "Alto padrão", true)}
					{toggle("aceita_permuta", "Aceita permuta", true)}
					{toggle("aceita_financiamento", "Aceita financiamento", true)}
				</div>
			</section>
			<section className="crm-form-card">
				<header>
					<span>03</span>
					<div>
						<h2>Valores e encargos</h2>
					</div>
				</header>
				<fieldset className="crm-modality">
					<legend>Modalidades do negócio</legend>
					{FINALIDADES.map((finalidade) => (
						<label key={finalidade.codigo}>
							<input
								type="checkbox"
								checked={selecionadas.includes(finalidade.codigo)}
								onChange={(evento) =>
									set(
										"finalidade",
										FINALIDADES.filter((item) =>
											item.codigo === finalidade.codigo ?
												evento.target.checked
											:	selecionadas.includes(item.codigo),
										)
											.map((item) => item.codigo)
											.join("_"),
									)
								}
							/>
							{finalidade.nome}
						</label>
					))}
				</fieldset>
				<div className="crm-form-grid">
					{FINALIDADES.filter((finalidade) => selecionadas.includes(finalidade.codigo)).map(
						(finalidade) => dinheiro(finalidade.campo, finalidade.rotuloValor),
					)}
					{dados.em_condominio !== false && dinheiro("valor_condominio", "Condomínio")}
					{dinheiro("valor_iptu", "IPTU anual")}
					{campo("taxas_extras", "Taxas extras (R$)", "number", true, { step: "0.01" })}
				</div>
			</section>
			<section className="crm-form-card">
				<header>
					<span>04</span>
					<div>
						<h2>Estrutura e características</h2>
					</div>
				</header>
				<div className="crm-structure-box">
					<h3>Ambientes e áreas</h3>
					<div className="crm-form-grid crm-numeric-grid">
						{!terreno && (
							<>
								{campo("quartos", comercial ? "Cômodos" : "Quartos", "number", false, { step: 1 })}
								{!comercial && campo("suites", "Suítes", "number", false, { step: 1 })}
								{campo("banheiros", "Banheiros", "number", false, { step: 1 })}
								{campo("vagas_garagem", "Vagas", "number", false, { step: 1 })}
								{campo("varandas", "Varandas", "number", true, { step: 1 })}
								{campo("terracos", "Terraços", "number", true, { step: 1 })}
								{[
									["salas", "Salas"],
									["cozinhas", "Cozinhas"],
									["areas_servico", "Áreas de serviço"],
									["dependencias", "Dependências"],
									["lavabos", "Lavabos (incluídos nos banheiros)"],
									["quintais", "Quintais"],
								].map(([chave, rotulo]) => (
									<span key={chave}>
										{campo(chave, rotulo, "number", true, { step: 1, min: 0, max: 50 })}
									</span>
								))}
								{campo("area_util", "Área útil (m²)", "number", false, { step: "0.01" })}
								{campo("area_construida", "Área construída (m²)", "number", true, { step: "0.01" })}
							</>
						)}
						{campo("area_terreno", "Área do terreno (m²)", "number", false, { step: "0.01" })}
						{campo("dimensoes_terreno", "Dimensões do terreno", "text", true, { maxLength: 100 })}
					</div>
				</div>
				<div className="crm-structure-box">
					<h3>Posição e unidade</h3>
					<div className="crm-form-grid crm-unit-grid">
						{select("orientacao_solar", "☀ Posição do sol", OPCOES_CAMPOS.orientacao_solar, true)}
						{!terreno && (
							<>
								{campo("numero_apartamento", "Apartamento/unidade")}
								{campo("andar", "Andar", "number", false, { step: 1 })}
								{campo("ano_construcao", "Ano de construção", "number", false, { step: 1 })}
							</>
						)}
					</div>
				</div>
				{(terreno || /casa/i.test(dados.tipo_imovel)) &&
					toggle("esquina", "Imóvel de esquina", true)}
				<CaracteristicasCampos catalogo={catalogo} dados={dados} atualizarCampo={set} />
				<fieldset className="crm-proximity">
					<legend>Próximo a</legend>
					<div className="crm-proximity-add">
						<input
							aria-label="Ponto de interesse próximo"
							maxLength={100}
							placeholder="Ex.: Supermercado Manaíra"
							value={proximo}
							onChange={(evento) => setProximo(evento.target.value)}
							onKeyDown={(evento) => {
								if (evento.key === "Enter") {
									evento.preventDefault();
									adicionarProximo();
								}
							}}
						/>
						<button
							className="crm-secondary"
							type="button"
							onClick={adicionarProximo}
							disabled={!proximo.trim() || (complementos.proximidades ?? []).length >= 30}
						>
							Adicionar
						</button>
					</div>
					<div className="crm-proximity-tags">
						{(complementos.proximidades ?? []).map((proximidade) => (
							<span className="crm-room-chip" key={proximidade}>
								{proximidade}
								<button
									type="button"
									aria-label={`Remover ${proximidade}`}
									onClick={() =>
										extra(
											"proximidades",
											(complementos.proximidades ?? []).filter((item) => item !== proximidade),
										)
									}
								>
									×
								</button>
							</span>
						))}
					</div>
				</fieldset>
			</section>

			{!solicitarAprovacao && (
				<section className="crm-form-card">
					<header>
						<span>05</span>
						<div>
							<h2>Operacional, acesso e chaves</h2>
						</div>
					</header>
					<VinculosContatos
						dados={complementos}
						extra={extra}
						proprietarios={dados.proprietarios}
						alterarProprietarios={(lista) => set("proprietarios", lista)}
						opcoes={opcoes}
						legados={valoresIniciais.responsaveis}
					/>
					{toggle("visita_acompanhada", "Visita acompanhada apenas por corretor", true)}
					<div className="crm-form-grid">
						{campo("horarios_visita", "Dias e horários para visita", "text", true, {
							maxLength: 1000,
						})}
						{select("chave_local", "Localização da chave", OPCOES_CAMPOS.chave_local, true)}
						{complementos.chave_local && complementos.chave_local !== "imobiliaria" && (
							<>
								{campo("chave_nome", "Responsável pela chave", "text", true, { maxLength: 160 })}
								{campo("chave_telefone", "Telefone do responsável", "tel", true, { maxLength: 30 })}
							</>
						)}
					</div>
					<label className="crm-field crm-private-note">
						Observações internas
						<textarea
							rows={4}
							maxLength={10000}
							value={complementos.observacoes_internas || ""}
							onChange={(evento) => extra("observacoes_internas", evento.target.value)}
						/>
					</label>
				</section>
			)}
			<section className="crm-form-card">
				<header>
					<span>06</span>
					<div>
						<h2>{arquivo ? "Descrição do registro" : "Divulgação e portais"}</h2>
					</div>
				</header>
				{campo("titulo", "Título do anúncio (100)", "text", false, { maxLength: 100 })}
				<p className="crm-muted">
					{dados.titulo.length}/100 caracteres · para publicar no Grupo OLX, use pelo menos 10.
				</p>
				<label className="crm-field">
					Descrição completa
					<textarea
						rows={8}
						maxLength={50000}
						value={dados.descricao}
						onChange={(evento) => set("descricao", evento.target.value)}
					/>
				</label>
				{!arquivo && !solicitarAprovacao && (
					<>
						<div className="crm-publication-switches">
							<fieldset>
								<legend>Site</legend>
								{toggle("publicado_site", "Publicar no site")}
								{togglePreco("venda", "Exibir preço de venda")}
								{togglePreco("aluguel", "Exibir preço de locação")}
							</fieldset>
							<fieldset>
								<legend>Grupo OLX</legend>
								{toggle("publicar_portais", "Publicar no Grupo OLX")}
								<div className="crm-toggle-row crm-compact-toggle">
									<span>Destaque no integrador</span>
									<input
										aria-label="Destaque no integrador"
										type="checkbox"
										role="switch"
										disabled
										checked={!!valoresIniciais.destaque && dados.publicar_portais}
										readOnly
									/>
								</div>
								<small>
									{dados.publicar_portais ?
										"Cota pendente de conexão ao integrador."
									:	"Ative a publicação no Grupo OLX para solicitar destaque."}
								</small>
								<p className="crm-notice">
									A escolha vale quando o envio ao Grupo OLX está ligado. A gestão confere no menu
									Grupo OLX.
								</p>
							</fieldset>
							<fieldset>
								<legend>Equipe</legend>
								{toggle("visivel_corretores", "Compartilhar com outros corretores")}
							</fieldset>
							<fieldset>
								<legend>Placa e exclusividade</legend>
								{toggle("permite_placa", "Permite colocar placa", true)}
								{toggle("tem_placa", "Possui placa atualmente")}
								{toggle("contrato_exclusividade", "Exclusividade", true)}
							</fieldset>
						</div>
					</>
				)}
			</section>
			<footer className="crm-form-save">
				{erro && <p role="alert">{erro}</p>}
				<span>
					{arquivo ?
						"Registro histórico separado do portfólio"
					: solicitarAprovacao ?
						"Alteração sujeita à aprovação"
					:	"As alterações só serão gravadas ao salvar"}
				</span>
				<button className="crm-primary" disabled={enviando || geoBusy || incomp.length > 0}>
					{geoBusy ?
						"Localizando endereço…"
					: enviando ?
						"Salvando…"
					: arquivo ?
						"Salvar no Arquivo"
					: solicitarAprovacao ?
						"Enviar para aprovação"
					:	"Salvar imóvel"}
				</button>
			</footer>
		</form>
	);
}
