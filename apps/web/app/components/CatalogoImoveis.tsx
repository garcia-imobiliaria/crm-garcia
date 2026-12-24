"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { carregarAcervo, dentroArea } from "@/lib/acervo-mapa";
import { areaReferencia, enderecoCard, tituloImovel } from "@/lib/apresentacao-imovel";
import { lerPaginaCatalogo } from "@/lib/catalogo";
import { contagemExibida } from "@/lib/contagem";
import { BOOLEANOS, FAIXAS, MINIMOS, STATUS } from "@/lib/filtros-imoveis";
import { chaveLocal, recentesPorLocal } from "@/lib/historico-local";
import {
	lerPosicaoCatalogo,
	paginaDoRetorno,
	POR_PAGINA,
	POSICAO_CATALOGO,
	textoDaPosicaoCatalogo,
} from "@/lib/posicao-catalogo";

import HistoricoLocal from "./HistoricoLocal";
import MapaImoveis from "./MapaImoveis";
import { PrecosCard, TagsImovel } from "./ResumoCard";
import { mensagemDeErro } from "./tipos";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "./ui/sheet";

import type { SubmitEvent } from "react";

import type { FichaArea } from "@crm/shared";

import type { Usuario } from "@/lib/tipos";

import type {
	CatalogoCaracteristicas,
	ItemCatalogo,
	LimitesMapa,
	ResultadoCatalogo,
} from "./tipos";

/**
 * Property or archive catalog: filters, infinite list and map, with the filters kept in the URL.
 *
 * @param props - Component props.
 * @param props.inicial - First page, rendered on the server.
 * @param props.filtrosIniciais - Query string of the first page.
 * @param props.catalogo - Feature catalog for the filters.
 * @param props.usuario - Logged-in user.
 * @param props.mapsKey - Google Maps key; empty hides the map.
 * @param props.arquivo - Whether this is the archive catalog.
 *
 * @returns The rendered element.
 */
export default function CatalogoImoveis({
	inicial,
	filtrosIniciais,
	catalogo,
	usuario,
	mapsKey,
	arquivo = false,
}: {
	inicial: ResultadoCatalogo;
	filtrosIniciais: string;
	catalogo: CatalogoCaracteristicas;
	usuario: Usuario;
	mapsKey: string;
	arquivo?: boolean;
}) {
	const [areaSelecionada, selecionarArea] = useState<FichaArea | null>(null),
		[exibirAtuais, alternarAtuais] = useState(false);
	const [local, abrirLocal] = useState<string | null>(null);
	const endpoint = arquivo ? "/api/arquivo" : "/api/imoveis",
		base = arquivo ? "/arquivo" : "/",
		destino = arquivo ? "/arquivo" : "/imovel",
		padrao = arquivo ? "status=todos&periodo=5anos" : "status=disponivel";
	const [filtros, setFiltros] = useState(filtrosIniciais),
		[bounds, setBounds] = useState<LimitesMapa | null>(null),
		[mapa, setMapa] = useState(true),
		[avancados, setAvancados] = useState(false),
		[limpezas, setLimpezas] = useState(0),
		[visaoGeral, setVisaoGeral] = useState(0);
	const consulta = new URLSearchParams(filtros);
	if (mapa && bounds && consulta.get("localizacao") !== "sem")
		Object.entries(bounds).forEach(([chave, valor]) => consulta.set(chave, String(valor)));
	const query = consulta.toString();
	const chaveConsulta = `${query}|${areaSelecionada?.id ?? ""}|${exibirAtuais}`;
	const [resultado, setResultado] = useState<ResultadoCatalogo>(inicial),
		[carregando, setCarregando] = useState(false),
		[substituindo, setSubstituindo] = useState(false),
		[erro, setErro] = useState(
			inicial.sucesso ? "" : inicial.erros?.join(" ") || inicial.mensagem || "",
		);
	const sentinel = useRef<HTMLDivElement>(null),
		lista = useRef<HTMLElement>(null),
		request = useRef<AbortController | null>(null),
		atual = useRef(filtrosIniciais),
		filtrosNoEndereco = useRef(filtrosIniciais),
		busy = useRef(false);
	// Where the list was when the user left it (read once, on arrival), the scroll still to apply
	// once those pages are back, and what to save on leaving.
	const chavePosicao = arquivo ? "crm-arquivo-posicao" : POSICAO_CATALOGO;
	const posicaoGuardada = useRef<string | null>(null),
		rolagemPendente = useRef<number | null>(null),
		saida = useRef({ chave: chaveConsulta, paginas: resultado.page, topo: 0 });
	const carregar = useCallback(
		async (pagina = 1) => {
			// Coming back to the same query: fetch the pages seen before, fresh, then scroll back.
			const posicao =
				pagina === 1 ? lerPosicaoCatalogo(posicaoGuardada.current, chaveConsulta) : null;
			if (posicao) posicaoGuardada.current = null;
			const retorno = posicao ? paginaDoRetorno(posicao.paginas) : null;
			if (pagina > 1 && busy.current) return;
			request.current?.abort();
			const controller = new AbortController();
			request.current = controller;
			busy.current = true;
			setCarregando(true);
			setSubstituindo(pagina === 1);
			setErro("");
			try {
				if (areaSelecionada || exibirAtuais) {
					const itens = await carregarAcervo(endpoint, query, controller.signal, exibirAtuais);
					const dados = itens.filter(
						(item) => !areaSelecionada || dentroArea(areaSelecionada, item),
					);
					if (!controller.signal.aborted) {
						rolagemPendente.current = posicao?.topo ?? null;
						setResultado({ sucesso: true, dados, total: dados.length, page: 1, total_paginas: 1 });
					}
					return;
				}
				const limite = retorno ? `&limit=${String(retorno.limit)}` : "";
				const res = await fetch(`${endpoint}?${query}&page=${String(pagina)}${limite}`, {
					signal: controller.signal,
				});
				const json = await lerPaginaCatalogo(res, "Não foi possível carregar os imóveis.");
				if (controller.signal.aborted) return;
				if (retorno && posicao) {
					// One request stood for several pages: number them as the list will continue.
					rolagemPendente.current = posicao.topo;
					setResultado({
						...json,
						page: retorno.paginas,
						total_paginas: Math.ceil(json.total / POR_PAGINA),
					});
					return;
				}
				setResultado((anterior) => ({
					...json,
					dados:
						pagina === 1 ?
							json.dados
						:	[
								...new Map<string, ItemCatalogo>(
									[...anterior.dados, ...json.dados].map((item): [string, ItemCatalogo] => [
										item.id,
										item,
									]),
								).values(),
							],
				}));
			} catch (falha) {
				if (falha instanceof Error && falha.name === "AbortError") return;
				// The previous cards stay while the new ones load, but not as the answer to a search
				// that failed.
				if (pagina === 1)
					setResultado({ sucesso: true, dados: [], total: 0, page: 1, total_paginas: 0 });
				setErro(mensagemDeErro(falha));
			} finally {
				if (request.current === controller) {
					setCarregando(false);
					busy.current = false;
				}
			}
		},
		[query, endpoint, areaSelecionada, exibirAtuais, chaveConsulta],
	);
	useEffect(() => {
		try {
			posicaoGuardada.current = sessionStorage.getItem(chavePosicao);
		} catch {
			// Storage is unavailable (private mode): the list starts from the top.
		}
		const elemento = lista.current;
		// The same object stays in the ref; its fields follow the list until it unmounts.
		const posicaoAtual = saida.current;
		const aoRolar = () => {
			posicaoAtual.topo = elemento?.scrollTop ?? 0;
		};
		elemento?.addEventListener("scroll", aoRolar, { passive: true });
		return () => {
			elemento?.removeEventListener("scroll", aoRolar);
			try {
				sessionStorage.setItem(chavePosicao, textoDaPosicaoCatalogo(posicaoAtual));
			} catch {
				// Storage is unavailable or full: coming back starts from the top.
			}
		};
	}, [chavePosicao]);
	useEffect(() => {
		saida.current.chave = chaveConsulta;
		saida.current.paginas = Math.max(resultado.page, 1);
		if (rolagemPendente.current !== null) {
			lista.current?.scrollTo(0, rolagemPendente.current);
			saida.current.topo = rolagemPendente.current;
			rolagemPendente.current = null;
		}
	}, [chaveConsulta, resultado]);
	useEffect(() => {
		// A filter chosen here replaces the position kept from before.
		if (filtros !== filtrosIniciais) posicaoGuardada.current = null;
	}, [filtros, filtrosIniciais]);
	useEffect(() => {
		if (atual.current !== chaveConsulta) {
			atual.current = chaveConsulta;
			lista.current?.scrollTo(0, 0);
			void carregar();
		}
		return () => request.current?.abort();
	}, [chaveConsulta, carregar]);
	useEffect(() => {
		if (!sentinel.current || carregando || erro || resultado.page >= resultado.total_paginas)
			return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0].isIntersecting) void carregar(resultado.page + 1);
			},
			{ root: lista.current, rootMargin: "200px" },
		);
		observer.observe(sentinel.current);
		return () => observer.disconnect();
	}, [resultado, carregando, erro, carregar]);
	useEffect(() => {
		try {
			sessionStorage.setItem(
				arquivo ? "crm-arquivo-retorno" : "crm-catalogo-retorno",
				`${base}?${filtros}`,
			);
		} catch {
			// Storage is unavailable (private mode, quota); the URL still keeps the filters.
		}
		// Only a filter chosen here changes the address. Rewriting it on arrival would make Next
		// discard a page the user has just opened from the menu.
		if (filtrosNoEndereco.current === filtros) return;
		filtrosNoEndereco.current = filtros;
		window.history.replaceState(null, "", `${base}?${filtros}`);
	}, [filtros, base, arquivo]);
	function aplicar(evento: SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		const parametros = new URLSearchParams();
		for (const [chave, valor] of new FormData(evento.currentTarget))
			if (typeof valor === "string" && valor) parametros.append(chave, valor);
		// The modality buttons' choice stands unless Finalidade was changed in the panel.
		const modalidadesAtuais = params.get("modalidades");
		const finalidadeMudou = avancados && (parametros.get("finalidade") ?? "") !== finalidadeExibida;
		if (modalidadesAtuais !== null && !finalidadeMudou) {
			parametros.delete("finalidade");
			parametros.set("modalidades", modalidadesAtuais);
		}
		if (!parametros.has("status")) parametros.set("status", arquivo ? "todos" : "disponivel");
		setFiltros(parametros.toString());
		setAvancados(false);
	}
	const params = new URLSearchParams(filtros);
	const modalidades = params.get("modalidades")?.split(",") ??
		params.get("finalidade")?.split("_") ?? ["venda", "aluguel", "temporada"];
	// What the panel's Finalidade shows before the user touches it.
	const finalidadeExibida =
		params.get("finalidade") ||
		(modalidades.length === 1 && modalidades[0] !== "nenhuma" ? modalidades[0] : "");
	function alternarModalidade(modalidade: string) {
		const novos =
			modalidades.includes(modalidade) ?
				modalidades.filter((item) => item !== modalidade)
			:	[...modalidades.filter((item) => item !== "nenhuma"), modalidade];
		const consulta = new URLSearchParams(filtros);
		consulta.delete("finalidade");
		consulta.set("modalidades", novos.join(",") || "nenhuma");
		setFiltros(consulta.toString());
	}

	return (
		<Sheet open={avancados} onOpenChange={setAvancados}>
			<div className={`crm-catalog ${mapa ? "" : "crm-catalog-wide"}`}>
				{arquivo && (
					<small className="crm-archive-period">
						{params.get("periodo") === "todos" ?
							"Todo o histórico"
						: params.get("periodo") === "personalizado" ?
							`Período: ${params.get("data_inicio")} a ${params.get("data_fim")}`
						:	"Últimos 5 anos"}{" "}
						· Altere o período nos filtros avançados.
					</small>
				)}
				<form id="filtros-catalogo" onSubmit={aplicar} className="crm-catalog-toolbar">
					<h1>{arquivo ? "Arquivo" : "Imóveis"}</h1>
					<input
						name="busca"
						aria-label="Pesquisar imóveis"
						key={params.get("busca") || ""}
						defaultValue={params.get("busca") || ""}
						placeholder="Código, bairro, cidade, tipo, finalidade…"
					/>
					<button type="submit" className="crm-primary">
						Aplicar
					</button>
					<SheetTrigger asChild>
						<button type="button" className="crm-secondary">
							Filtros avançados <span className="crm-chevron" aria-hidden="true" />
						</button>
					</SheetTrigger>
					{["administrador", "gerente", "corretor"].includes(usuario.perfil) && (
						<Link
							href={arquivo ? "/imovel/novo?tipo=arquivo" : "/imovel/novo"}
							className="crm-primary"
						>
							＋ {arquivo ? "Novo registro" : "Novo imóvel"}
						</Link>
					)}
				</form>
				<div className="crm-catalog-meta">
					<div className="crm-modalidades-rapidas">
						{[
							["venda", "Venda"],
							["aluguel", "Aluguel"],
							["temporada", "Temporada"],
						].map(([valor, rotulo]) => (
							<button
								type="button"
								key={valor}
								className={`crm-modalidade-${valor}`}
								aria-pressed={modalidades.includes(valor)}
								onClick={() => alternarModalidade(valor)}
							>
								{rotulo}
							</button>
						))}
					</div>
					<span aria-live="polite">
						{carregando ?
							"Atualizando…"
						:	`${resultado.total || 0} ${resultado.total === 1 ? "imóvel" : "imóveis"}${mapa && bounds && params.get("localizacao") !== "sem" ? " nesta região" : ""}`
						}
					</span>
					<div>
						{mapa && usuario.perfil !== "marketing" && (
							<button
								onClick={() => {
									setBounds(null);
									setVisaoGeral((atual) => atual + 1);
								}}
							>
								Visão geral
							</button>
						)}

						<button
							onClick={() => {
								setMapa(!mapa);
								setBounds(null);
							}}
						>
							{mapa ? "Ocultar mapa" : "Mostrar mapa"}
						</button>
					</div>
				</div>
				<div className="crm-catalog-body">
					<section
						ref={lista}
						className={`crm-catalog-results ${carregando && substituindo ? "crm-substituindo" : ""}`}
						aria-label="Imóveis encontrados"
						aria-busy={carregando}
					>
						{erro && (
							<div role="alert" className="crm-notice">
								{erro} <button onClick={() => carregar()}>Tentar novamente</button>
							</div>
						)}
						<div className="crm-compact-grid">
							{(arquivo ?
								[
									...recentesPorLocal(resultado.dados.filter((item) => !item.registro_atual)),
									...resultado.dados.filter((item) => item.registro_atual),
								]
							:	resultado.dados
							).map((item) => (
								<Link
									onClick={(evento) => {
										if (arquivo && !item.registro_atual && !evento.ctrlKey && !evento.metaKey) {
											evento.preventDefault();
											abrirLocal(chaveLocal(item));
										}
									}}
									className="crm-property"
									href={`${arquivo && "registro_atual" in item && item.registro_atual ? "/imovel" : destino}/${item.id}`}
									key={item.id}
								>
									{arquivo && !("registro_atual" in item && item.registro_atual) && (
										<small className="crm-archive-date">
											{new Date(item.data_evento ?? "").toLocaleDateString("pt-BR", {
												timeZone: "UTC",
											})}{" "}
											· {item.origem}
										</small>
									)}
									<div className="crm-property-image">
										{item.foto_capa ?
											<Image
												src={item.foto_capa}
												alt={item.titulo ?? ""}
												width={400}
												height={240}
												unoptimized
											/>
										:	<div className="crm-no-photo">
												⌂<small>Sem foto</small>
											</div>
										}
										<TagsImovel imovel={item} mostrarNoSite={!arquivo} />
										{arquivo && (
											<span className="crm-registro-origem">
												{"registro_atual" in item && item.registro_atual ?
													"Imóvel atual"
												:	"Arquivo"}
											</span>
										)}
									</div>
									<div className="crm-property-info">
										<h2 title={tituloImovel(item)}>{tituloImovel(item)}</h2>
										<p className="crm-card-address">{enderecoCard(item)}</p>
										<p className="crm-property-location">
											{[item.bairro, item.cidade].filter(Boolean).join(", ")}
										</p>
										<div className="crm-property-value">
											<PrecosCard imovel={item} />
										</div>
										<div className="crm-card-facts">
											<span>{areaReferencia(item)?.toLocaleString("pt-BR") ?? "—"} m²</span>
											{(
												[
													[item.quartos, "quarto", "quartos", "traco"],
													[item.suites, "suíte", "suítes", "traco"],
													[item.banheiros, "banheiro", "banheiros", "traco"],
													[item.vagas_garagem, "vaga", "vagas", "oculta"],
												] as const
											).map(([valor, singular, plural, ausente]) => {
												const contagem = contagemExibida(valor, ausente);
												return contagem === null ? null : (
														<span key={plural}>
															{contagem} {contagem === 1 ? singular : plural}
														</span>
													);
											})}
										</div>
									</div>
								</Link>
							))}
						</div>
						{!carregando && !resultado.dados.length && (
							<div className="crm-empty">
								<h2>Nenhum imóvel encontrado</h2>
								<p>Ajuste a busca ou retorne à visão geral do mapa.</p>
							</div>
						)}
						<div ref={sentinel} className="crm-scroll-footer">
							{carregando ?
								"Carregando imóveis…"
							: resultado.page < resultado.total_paginas ?
								<button onClick={() => carregar(resultado.page + 1)}>Carregar mais imóveis</button>
							:	"Você chegou ao fim dos resultados."}
						</div>
					</section>
					{arquivo && local && <HistoricoLocal local={local} fechar={() => abrirLocal(null)} />}
					{mapa && (!arquivo || !local) && (
						<aside className="crm-map-pane" aria-label="Mapa de imóveis">
							<MapaImoveis
								areaSelecionada={areaSelecionada}
								onArea={selecionarArea}
								exibirAtuais={exibirAtuais}
								onAtuais={arquivo ? alternarAtuais : undefined}
								permitirAreas={["administrador", "gerente", "corretor"].includes(usuario.perfil)}
								mapsKey={usuario.perfil === "marketing" ? "" : mapsKey}
								filtros={filtros}
								onBounds={setBounds}
								restrito={usuario.perfil === "marketing"}
								visaoGeral={visaoGeral}
								onHistorico={arquivo ? abrirLocal : undefined}
								endpoint={endpoint}
								destino={destino}
							/>
						</aside>
					)}
				</div>
				<SheetContent
					aria-describedby={undefined}
					showCloseButton={false}
					className="crm-filter-overlay gap-0"
					overlayClassName="crm-filter-scrim"
				>
					<header>
						<div>
							<small>REFINE SUA BUSCA</small>
							<SheetTitle>Filtros avançados</SheetTitle>
						</div>
						<SheetClose asChild>
							<button type="button" aria-label="Fechar filtros avançados">
								×
							</button>
						</SheetClose>
					</header>
					<div className="crm-advanced-fields" key={`${String(limpezas)} ${filtros}`}>
						{arquivo && (
							<fieldset className="crm-periodo-filtro">
								<legend>Data do negócio</legend>
								<select
									aria-label="Período do Arquivo"
									form="filtros-catalogo"
									name="periodo"
									defaultValue={params.get("periodo") || "5anos"}
								>
									<option value="5anos">Últimos 5 anos</option>
									<option value="todos">Todo o histórico</option>
									<option value="personalizado">Período personalizado / um ano</option>
								</select>
								<div className="crm-range">
									{[
										["data_inicio", "De"],
										["data_fim", "Até"],
									].map(([campo, rotulo]) => (
										<label key={campo}>
											{rotulo}
											<input
												type="date"
												name={campo}
												form="filtros-catalogo"
												defaultValue={params.get(campo) || ""}
											/>
										</label>
									))}
								</div>
								<small>Para um ano, selecione de 01/01 a 31/12 no período personalizado.</small>
							</fieldset>
						)}
						{["cidade", "bairro", "estado"].map((campo) => (
							<label key={campo}>
								{{ cidade: "Cidade", bairro: "Bairro", estado: "UF" }[campo]}
								<input
									form="filtros-catalogo"
									name={campo}
									defaultValue={params.get(campo) || ""}
								/>
							</label>
						))}
						{(
							[
								[
									"tipo_imovel",
									"Tipo",
									catalogo.tipos.map((tipo) => [tipo.valor, tipo.valor.replaceAll("_", " ")]),
								],
								["status", "Status", Object.entries(STATUS)],
								...(arquivo ?
									[]
								:	[
										[
											"no_site",
											"No site",
											[
												["true", "Sim"],
												["false", "Não"],
											],
										],
									]),
								[
									"finalidade",
									"Finalidade",
									[
										["venda", "Venda"],
										["aluguel", "Locação"],
										["temporada", "Temporada"],
									],
								],
								...BOOLEANOS.map(([campo, rotulo]) => [
									campo,
									rotulo,
									[
										["true", "Sim"],
										["false", "Não"],
									],
								]),
								["localizacao", "Localização", [["com", "Com coordenadas"]]],
							] as [string, string, [string, string][]][]
						).map(([campo, nome, opcoes]) => (
							<label key={campo}>
								{nome}
								<select
									form="filtros-catalogo"
									name={campo}
									defaultValue={
										params.get(campo) || (campo === "finalidade" ? finalidadeExibida : "")
									}
								>
									{campo !== "status" && <option value="">Todos</option>}
									{campo === "finalidade" && params.get(campo)?.includes("_") && (
										<option value={params.get(campo) ?? ""}>
											{params.get(campo)?.replaceAll("_", " + ")}
										</option>
									)}
									{opcoes.map(([valor, rotulo]) => (
										<option value={valor} key={valor}>
											{rotulo}
										</option>
									))}
								</select>
							</label>
						))}
						{FAIXAS.map(([campo, rotulo]) => (
							<fieldset key={campo}>
								<legend>{rotulo}</legend>
								<div className="crm-range">
									{["min", "max"].map((limite) => (
										<input
											form="filtros-catalogo"
											key={limite}
											name={`${campo}_${limite}`}
											type="number"
											min="0"
											step="0.01"
											placeholder={limite === "min" ? "De" : "Até"}
											aria-label={`${rotulo} ${limite}`}
											defaultValue={params.get(`${campo}_${limite}`) || ""}
										/>
									))}
								</div>
							</fieldset>
						))}
						{MINIMOS.map(([campo, rotulo]) => (
							<label key={campo}>
								{rotulo} (mínimo)
								<input
									form="filtros-catalogo"
									name={`${campo}_min`}
									type="number"
									min="0"
									defaultValue={params.get(`${campo}_min`) || ""}
								/>
							</label>
						))}
						<fieldset className="crm-features-filter">
							<legend>Características</legend>
							{catalogo.dados
								.filter(
									(caracteristica) =>
										caracteristica.ativo ||
										params.getAll("caracteristicas").includes(caracteristica.codigo),
								)
								.map((caracteristica) => (
									<label key={caracteristica.codigo}>
										<input
											form="filtros-catalogo"
											name="caracteristicas"
											type="checkbox"
											value={caracteristica.codigo}
											defaultChecked={params
												.getAll("caracteristicas")
												.includes(caracteristica.codigo)}
										/>
										{caracteristica.nome}
									</label>
								))}
						</fieldset>
					</div>
					<footer>
						<button
							className="crm-secondary"
							onClick={() => {
								setFiltros(padrao);
								setBounds(null);
								// Recreates the fields, so values typed but not applied go away too.
								setLimpezas((atual) => atual + 1);
							}}
						>
							Limpar filtros
						</button>
						<button className="crm-primary" form="filtros-catalogo">
							Aplicar filtros
						</button>
					</footer>
				</SheetContent>
				{!avancados &&
					[...params.entries()]
						.filter(([chave]) => chave !== "busca")
						.map(([chave, valor], posicao) => (
							<input
								key={posicao}
								type="hidden"
								form="filtros-catalogo"
								name={chave}
								value={valor}
							/>
						))}
			</div>
		</Sheet>
	);
}
