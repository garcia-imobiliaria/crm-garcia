"use client";
import type { ImovelCompleto } from "./tipos";
import {
	CatalogoCaracteristicas,
	DadosComplementaresForm,
	OpcoesVinculos,
	RegistroArquivo,
	dadosDaResposta,
	mensagemDeErro,
} from "./tipos";
import * as z from "zod";
import { useState, type SubmitEvent, type InputHTMLAttributes } from "react";
import VinculosContatos from "./VinculosContatos";
import { useRouter } from "next/navigation";
import { enviarApi } from "@/lib/api-client";
import { FINALIDADES } from "@/lib/finalidades";
import CaracteristicasCampos, { incompatibilidadesCaracteristicas } from "./CaracteristicasCampos";
import LocalizacaoImovel from "./LocalizacaoImovel";
import GeocodificacaoEndereco from "./GeocodificacaoEndereco";
import {
	archiveWriteResponse,
	createdIdResponse,
	propertyCreatedResponse,
	propertyWriteResponse,
} from "@crm/shared";

/** ViaCEP answer: the address of a CEP, or `erro` when the CEP does not exist. */
const enderecoViaCep = z.object({
	erro: z.union([z.boolean(), z.string()]).optional(),
	logradouro: z.string().optional(),
	bairro: z.string().optional(),
	localidade: z.string().optional(),
	uf: z.string().optional(),
});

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
	publicar_portais: boolean;
	visivel_corretores: boolean;
	tem_placa: boolean;
	tipo_imovel: string;
	finalidade: string;
	status: string;
	em_condominio: boolean | null;
	caracteristicas: string[];
	dados_complementares: DadosComplementaresForm;
}
type Payload = Record<string, unknown> & { dados_complementares: Record<string, unknown> };
interface EventoForm {
	data_evento: string;
	origem: string;
	imovel_id: string;
}
const ROTULOS_TIPO: Record<string, string> = { galpao: "Galpão", sala_comercial: "Sala comercial" };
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
	"mostrar_valor_site",
	"exclusividade_captacao",
	"exclusividade_venda",
];
const numeroExtra = [
	"salas",
	"cozinhas",
	"varandas",
	"areas_servico",
	"dependencias",
	"area_construida",
	"area_terreno",
	"taxas_extras",
];
const monetario = (n: unknown) =>
	n === null || n === undefined || n === ""
		? ""
		: Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function iniciar(v: Partial<ImovelCompleto>, padrao = false): DadosForm {
	const campos: Record<string, unknown> = v;
	const proprietarioLegado = v.dados_complementares?.proprietario_id as string | undefined;
	return {
		...Object.fromEntries(textos.map((c) => [c, campos[c] ?? ""])),
		...Object.fromEntries(numeros.map((c) => [c, campos[c] ?? ""])),
		...Object.fromEntries(moedas.map((c) => [c, monetario(campos[c])])),
		...Object.fromEntries(bools.map((c) => [c, campos[c] ?? false])),
		tipo_imovel: v.tipo_imovel || "apartamento",
		finalidade: v.finalidade || "venda",
		status: v.ativo === false ? "inativo" : v.status || "disponivel",
		em_condominio: v.em_condominio ?? null,
		caracteristicas: v.caracteristicas ?? [],
		dados_complementares: {
			...(padrao ? { uso: "residencial", etapa: "pronto" } : {}),
			...v.dados_complementares,
			...(v.proprietarios?.length
				? {
						proprietarios: v.proprietarios.map((p) => ({
							id: p.id,
							percentual: p.percentual == null ? null : Number(p.percentual),
						})),
					}
				: proprietarioLegado
					? { proprietarios: [{ id: proprietarioLegado, percentual: 100 }] }
					: {}),
		},
	} as DadosForm;
}
function normalizar(dados: DadosForm): Payload {
	const d: Record<string, unknown> = { ...dados };
	return {
		...dados,
		...Object.fromEntries(numeros.map((c) => [c, d[c] === "" ? null : Number(d[c])])),
		...Object.fromEntries(
			moedas.map((c) => [
				c,
				d[c] === "" ? null : Number(String(d[c]).replaceAll(".", "").replace(",", ".")),
			]),
		),
		dados_complementares: Object.fromEntries(
			Object.entries(dados.dados_complementares).map(([k, v]) => [
				k,
				v === "" ? null : numeroExtra.includes(k) ? Number(v) : v,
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
		[evento, setEvento] = useState<EventoForm>({
			data_evento: registroArquivo?.data_evento.slice(0, 10) || "",
			origem: registroArquivo?.origem || "imobiliaria",
			imovel_id: registroArquivo?.imovel_id || "",
		}),
		[erro, setErro] = useState(""),
		[enviando, setEnviando] = useState(false),
		[proximo, setProximo] = useState(""),
		[cepBusy, setCepBusy] = useState(false),
		[geoBusy, setGeoBusy] = useState(false);
	const registro: Record<string, unknown> = { ...dados },
		d = dados.dados_complementares,
		terreno = /terreno|lote/i.test(dados.tipo_imovel),
		comercial = d.uso?.includes("comercial") || /comercial|galpao|loja/.test(dados.tipo_imovel),
		selecionadas = dados.finalidade.split("_"),
		incomp = incompatibilidadesCaracteristicas(catalogo, dados);
	const set = (c: string, v: unknown) => setDados((a) => ({ ...a, [c]: v })),
		extra = (c: string, v: unknown) =>
			setDados((a) => ({ ...a, dados_complementares: { ...a.dados_complementares, [c]: v } }));
	function campo(
		c: string,
		n: string,
		t = "text",
		ext = false,
		props: InputHTMLAttributes<HTMLInputElement> = {},
	) {
		const v = (ext ? d : registro)[c];
		return (
			<label className="crm-field" key={c}>
				<span>{n}</span>
				<input
					type={t}
					min={t === "number" ? 0 : undefined}
					step={t === "number" ? "any" : undefined}
					value={String(v ?? "")}
					onChange={(e) => (ext ? extra : set)(c, e.target.value)}
					{...props}
				/>
			</label>
		);
	}
	function select(c: string, n: string, opts: string[][], ext = false) {
		return (
			<label className="crm-field" key={c}>
				<span>{n}</span>
				<select
					value={String((ext ? d : registro)[c] ?? "")}
					onChange={(e) =>
						(ext ? extra : set)(
							c,
							e.target.value ||
								(["tipo_imovel", "status"].includes(c) ? (ext ? d : registro)[c] : null),
						)
					}
				>
					{!["tipo_imovel", "status"].includes(c) && <option value="">Não informado</option>}
					{opts.map(([v, label]) => (
						<option key={v} value={v}>
							{label}
						</option>
					))}
				</select>
			</label>
		);
	}
	function toggle(c: string, n: string, ext = false) {
		return (
			<div className="crm-toggle-row crm-compact-toggle" key={c}>
				<span>{n}</span>
				<input
					aria-label={n}
					type="checkbox"
					role="switch"
					checked={!!(ext ? d : registro)[c]}
					onChange={(e) => (ext ? extra : set)(c, e.target.checked)}
				/>
			</div>
		);
	}
	function dinheiro(c: string, n: string) {
		return (
			<label className="crm-field" key={c}>
				<span>{n}</span>
				<div className="crm-money-input">
					<span>R$</span>
					<input
						inputMode="numeric"
						maxLength={20}
						value={String(registro[c] ?? "")}
						onChange={(e) => {
							const dig = e.target.value.replace(/\D/g, "");
							set(c, dig ? monetario(Number(dig) / 100) : "");
						}}
					/>
				</div>
			</label>
		);
	}
	async function cep() {
		const limpo = dados.cep.replace(/\D/g, "");
		if (limpo.length !== 8) return;
		setCepBusy(true);
		try {
			const r = await fetch(`https://viacep.com.br/ws/${limpo}/json/`, {
				signal: AbortSignal.timeout(8000),
			});
			if (!r.ok) throw Error();
			const v = enderecoViaCep.parse(await r.json());
			if (v.erro) throw Error();
			setDados((a) =>
				a.cep.replace(/\D/g, "") !== limpo
					? a
					: {
							...a,
							logradouro: v.logradouro || a.logradouro,
							bairro: v.bairro || a.bairro,
							cidade: v.localidade || a.cidade,
							estado: v.uf || a.estado,
						},
			);
		} catch {
			setErro("Não foi possível consultar o CEP. Preencha o endereço manualmente.");
		} finally {
			setCepBusy(false);
		}
	}
	async function salvar(e: SubmitEvent<HTMLFormElement>) {
		e.preventDefault();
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
			const payload: Record<string, unknown> = imovelId
				? Object.fromEntries(
						Object.entries(novos).filter(
							([k, v]) => JSON.stringify(v) !== JSON.stringify(antes[k]),
						),
					)
				: novos;
			if (solicitarAprovacao && payload.dados_complementares)
				payload.dados_complementares = Object.fromEntries(
					Object.entries(payload.dados_complementares as Record<string, unknown>).filter(
						([k, v]) => JSON.stringify(v) !== JSON.stringify(antes.dados_complementares[k]),
					),
				);
			if (origemArquivo) {
				const r = await enviarApi(`/arquivo/${origemArquivo}/reabrir`, createdIdResponse, {
					method: "POST",
					body: { dados: novos },
				});
				router.push(`/imovel/${dadosDaResposta(r).id}`);
			} else if (arquivo) {
				await enviarApi(
					registroArquivo ? `/arquivo/${registroArquivo.id}` : "/arquivo",
					archiveWriteResponse,
					{
						method: registroArquivo ? "PUT" : "POST",
						body: { dados: novos, ...evento },
					},
				);
				router.push("/arquivo");
			} else {
				if (!Object.keys(payload).length) throw Error("Nenhuma alteração para salvar.");
				if (imovelId) {
					const r = await enviarApi(`/imoveis/${imovelId}`, propertyWriteResponse, {
						method: "PUT",
						body: payload,
					});
					router.push(
						r && "pendente" in r ? "/solicitacoes-edicao?enviado=1" : `/imovel/${imovelId}`,
					);
				} else {
					const r = await enviarApi("/imoveis", propertyCreatedResponse, { body: payload });
					router.push(`/imovel/${dadosDaResposta(r).id}`);
				}
			}
			router.refresh();
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setEnviando(false);
		}
	}
	function adicionarProximo() {
		const nome = proximo.trim();
		if (
			nome &&
			!(d.proximidades ?? []).some((x) => x.toLocaleLowerCase() === nome.toLocaleLowerCase()) &&
			(d.proximidades ?? []).length < 30
		)
			extra("proximidades", [...(d.proximidades ?? []), nome]);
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
			...catalogo.tipos.map((t) => t.valor),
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
					onChange={(e) => setArquivo(e.target.value === "sim")}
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
								value={evento.data_evento}
								onChange={(e) => setEvento((a) => ({ ...a, data_evento: e.target.value }))}
							/>
						</label>
						<label className="crm-field">
							Origem
							<select
								value={evento.origem}
								onChange={(e) => setEvento((a) => ({ ...a, origem: e.target.value }))}
							>
								<option value="imobiliaria">Nossa imobiliária</option>
								<option value="concorrente">Concorrente</option>
								<option value="externo">Corretor externo</option>
							</select>
						</label>
						<label className="crm-field">
							Vincular ao imóvel (opcional)
							<select
								value={evento.imovel_id}
								onChange={(e) => setEvento((a) => ({ ...a, imovel_id: e.target.value }))}
							>
								<option value="">Sem vínculo</option>
								{(opcoes.imoveis ?? []).map((i) => (
									<option key={i.id} value={i.id}>
										{i.titulo || i.tipo_imovel} · cód. {i.codigo_referencia}
									</option>
								))}
							</select>
						</label>
					</div>
				)}
				<div className="crm-form-grid crm-address-street">
					<label className="crm-field crm-span-2">
						<span>Logradouro e número {!arquivo && "*"}</span>
						<input
							required={!arquivo}
							maxLength={220}
							value={[dados.logradouro, dados.numero].filter(Boolean).join(", ")}
							placeholder="Avenida Rio Grande do Norte, 69"
							onChange={(e) => {
								const texto = e.target.value,
									m = /^(.*),\s*(\d[\w/ -]*)$/.exec(texto);
								setDados((a) => ({ ...a, logradouro: m ? m[1] : texto, numero: m ? m[2] : "" }));
							}}
						/>
					</label>
					{campo("complemento", "Complemento", "text", false, { maxLength: 100 })}
				</div>
				<div className="crm-form-grid crm-address-local">
					{campo("cidade", "Cidade *", "text", false, { required: true, maxLength: 100 })}
					{campo("bairro", "Bairro *", "text", false, { required: true, maxLength: 100 })}
					{campo("estado", "UF *", "text", false, {
						required: true,
						maxLength: 2,
						style: { textTransform: "uppercase" },
					})}
					{campo(
						"cep",
						cepBusy ? "CEP · consultando…" : `CEP ${arquivo ? "" : "*"}`,
						"text",
						false,
						{ required: !arquivo, maxLength: 9, onBlur: () => void cep() },
					)}
				</div>
				<GeocodificacaoEndereco
					imovel={dados}
					onBusy={setGeoBusy}
					onChange={(p) =>
						setDados((a) => ({ ...a, latitude: p.lat.toFixed(7), longitude: p.lng.toFixed(7) }))
					}
				/>
				<LocalizacaoImovel
					imovel={dados}
					editar
					onChange={(p) =>
						setDados((a) => ({ ...a, latitude: p.lat.toFixed(7), longitude: p.lng.toFixed(7) }))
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
						onClick={() => setDados((a) => ({ ...a, latitude: "", longitude: "" }))}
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
					{select(
						"uso",
						"Finalidade",
						[
							["residencial", "Residencial"],
							["comercial", "Comercial"],
							["residencial_comercial", "Residencial e comercial"],
							["rural", "Rural"],
						],
						true,
					)}
					{select(
						"tipo_imovel",
						"Tipo",
						tipos.map((t) => [
							t,
							ROTULOS_TIPO[t] || t.replaceAll("_", " ").replace(/^./, (x) => x.toUpperCase()),
						]),
					)}
					{select(
						"etapa",
						"Etapa da construção",
						[
							["projeto", "Em projeto"],
							["construcao", "Em construção"],
							["pronto", "Pronto"],
						],
						true,
					)}
					{select(
						"status",
						"Status",
						[
							["disponivel", "Disponível"],
							["reservado", "Em negociação"],
							["vendido", "Vendido"],
							["alugado", "Alugado"],
							["inativo", "Inativo"],
						].filter(
							([v]) =>
								arquivo ||
								!imovelId ||
								!["vendido", "alugado"].includes(v) ||
								v === originais.status,
						),
					)}
				</div>
				<div className="crm-form-toggles">
					{toggle("alto_padrao", "Alto padrão", true)}
					{toggle("aceita_permuta", "Aceita permuta", true)}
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
					{FINALIDADES.map((f) => (
						<label key={f.codigo}>
							<input
								type="checkbox"
								checked={selecionadas.includes(f.codigo)}
								onChange={(e) =>
									set(
										"finalidade",
										FINALIDADES.filter((x) =>
											x.codigo === f.codigo ? e.target.checked : selecionadas.includes(x.codigo),
										)
											.map((x) => x.codigo)
											.join("_"),
									)
								}
							/>
							{f.nome}
						</label>
					))}
				</fieldset>
				<div className="crm-form-grid">
					{FINALIDADES.filter((f) => selecionadas.includes(f.codigo)).map((f) =>
						dinheiro(f.campo, f.rotuloValor),
					)}
					{dinheiro("valor_iptu", "IPTU anual")}
					{dados.em_condominio !== false && dinheiro("valor_condominio", "Condomínio")}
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
								{campo("area_util", "Área útil (m²)", "number", false, { step: "0.01" })}
								{campo("area_construida", "Área construída (m²)", "number", true, { step: "0.01" })}
							</>
						)}
						{campo("area_terreno", "Área do terreno (m²)", "number", true, { step: "0.01" })}
						{campo("dimensoes_terreno", "Dimensões do terreno", "text", true, { maxLength: 100 })}
					</div>
				</div>
				<div className="crm-structure-box">
					<h3>Posição e unidade</h3>
					<div className="crm-form-grid crm-unit-grid">
						{select(
							"orientacao_solar",
							"☀ Posição do sol",
							["norte", "sul", "leste", "oeste", "nordeste", "noroeste", "sudeste", "sudoeste"].map(
								(x) => [x, `Face ${x}`],
							),
							true,
						)}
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
							onChange={(e) => setProximo(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") {
									e.preventDefault();
									adicionarProximo();
								}
							}}
						/>
						<button
							className="crm-secondary"
							type="button"
							onClick={adicionarProximo}
							disabled={!proximo.trim() || (d.proximidades ?? []).length >= 30}
						>
							Adicionar
						</button>
					</div>
					<div className="crm-proximity-tags">
						{(d.proximidades ?? []).map((p) => (
							<span className="crm-room-chip" key={p}>
								{p}
								<button
									type="button"
									aria-label={`Remover ${p}`}
									onClick={() =>
										extra(
											"proximidades",
											(d.proximidades ?? []).filter((v) => v !== p),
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
						dados={d}
						extra={extra}
						opcoes={opcoes}
						legados={valoresIniciais.responsaveis}
					/>
					{toggle("visita_acompanhada", "Visita acompanhada apenas por corretor", true)}
					<div className="crm-form-grid">
						{campo("horarios_visita", "Dias e horários para visita", "text", true, {
							maxLength: 1000,
						})}
						{select(
							"chave_local",
							"Localização da chave",
							["imobiliaria", "portaria", "proprietario", "caseiro", "vizinho", "outros"].map(
								(x) => [
									x,
									x === "imobiliaria"
										? "Imobiliária"
										: x === "proprietario"
											? "Proprietário"
											: x.charAt(0).toUpperCase() + x.slice(1),
								],
							),
							true,
						)}
						{d.chave_local && d.chave_local !== "imobiliaria" && (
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
							value={d.observacoes_internas || ""}
							onChange={(e) => extra("observacoes_internas", e.target.value)}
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
						onChange={(e) => set("descricao", e.target.value)}
					/>
				</label>
				{!arquivo && !solicitarAprovacao && (
					<>
						<div className="crm-publication-switches">
							{toggle("publicado_site", "Publicar no site")}
							<div>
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
									{dados.publicar_portais
										? "Cota pendente de conexão ao integrador."
										: "Ative a publicação no Grupo OLX para solicitar destaque."}
								</small>
							</div>
							{toggle("exibir_valor_venda", "Exibir preço de venda", true)}
							{toggle("exibir_valor_aluguel", "Exibir preço de locação", true)}
							{toggle("visivel_corretores", "Compartilhar com outros corretores")}
						</div>
						<p className="crm-notice">
							Site e portais ainda não conectados. As preferências ficam salvas para a integração.
						</p>
						<div className="crm-form-toggles">
							{toggle("permite_placa", "Permite colocar placa", true)}
							{toggle("tem_placa", "Possui placa atualmente")}
							{toggle("contrato_exclusividade", "Exclusividade", true)}
						</div>
					</>
				)}
			</section>
			<footer className="crm-form-save">
				{erro && <p role="alert">{erro}</p>}
				<span>
					{arquivo
						? "Registro histórico separado do portfólio"
						: solicitarAprovacao
							? "Alteração sujeita à aprovação"
							: "As alterações só serão gravadas ao salvar"}
				</span>
				<button className="crm-primary" disabled={enviando || geoBusy || incomp.length > 0}>
					{geoBusy
						? "Localizando endereço…"
						: enviando
							? "Salvando…"
							: arquivo
								? "Salvar no Arquivo"
								: solicitarAprovacao
									? "Enviar para aprovação"
									: "Salvar imóvel"}
				</button>
			</footer>
		</form>
	);
}
