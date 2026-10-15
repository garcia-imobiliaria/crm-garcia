"use client";
import { useState, useEffect, useRef, useCallback, type SubmitEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { TagsImovel, PrecosCard } from "./ResumoCard";
import MapaImoveis from "./MapaImoveis";
import { FAIXAS, MINIMOS, BOOLEANOS, STATUS } from "@/lib/filtros-imoveis";
import { enderecoCard, tituloImovel, areaReferencia } from "@/lib/apresentacao-imovel";
import { lerPaginaCatalogo } from "@/lib/catalogo";
import type { Usuario } from "@/lib/tipos";
import {
	mensagemDeErro,
	type CatalogoCaracteristicas,
	type ItemCatalogo,
	type LimitesMapa,
	type ResultadoCatalogo,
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
	const endpoint = arquivo ? "/api/arquivo" : "/api/imoveis",
		base = arquivo ? "/arquivo" : "/",
		destino = arquivo ? "/arquivo" : "/imovel",
		padrao = arquivo ? "status=todos&periodo=5anos" : "status=disponivel";
	const [filtros, setFiltros] = useState(filtrosIniciais),
		[bounds, setBounds] = useState<LimitesMapa | null>(null),
		[mapa, setMapa] = useState(true),
		[avancados, setAvancados] = useState(false),
		[visaoGeral, setVisaoGeral] = useState(0);
	const consulta = new URLSearchParams(filtros);
	if (mapa && bounds && consulta.get("localizacao") !== "sem")
		Object.entries(bounds).forEach(([k, v]) => consulta.set(k, String(v)));
	const query = consulta.toString();
	const [resultado, setResultado] = useState<ResultadoCatalogo>(inicial),
		[carregando, setCarregando] = useState(false),
		[erro, setErro] = useState(
			inicial.sucesso ? "" : inicial.erros?.join(" ") || inicial.mensagem || "",
		);
	const sentinel = useRef<HTMLDivElement>(null),
		lista = useRef<HTMLElement>(null),
		request = useRef<AbortController | null>(null),
		atual = useRef(filtrosIniciais),
		busy = useRef(false);
	const carregar = useCallback(
		async (pagina = 1) => {
			if (pagina > 1 && busy.current) return;
			request.current?.abort();
			const controller = new AbortController();
			request.current = controller;
			busy.current = true;
			setCarregando(true);
			setErro("");
			if (pagina === 1)
				setResultado({ sucesso: true, dados: [], total: 0, page: 1, total_paginas: 0 });
			try {
				const res = await fetch(`${endpoint}?${query}&page=${pagina}`, {
					signal: controller.signal,
				});
				const json = await lerPaginaCatalogo(res, "Não foi possível carregar os imóveis.");
				if (controller.signal.aborted) return;
				setResultado((prev) => ({
					...json,
					dados:
						pagina === 1
							? json.dados
							: [
									...new Map<string, ItemCatalogo>(
										[...prev.dados, ...json.dados].map((i): [string, ItemCatalogo] => [i.id, i]),
									).values(),
								],
				}));
			} catch (e) {
				if (!(e instanceof Error && e.name === "AbortError")) setErro(mensagemDeErro(e));
			} finally {
				if (request.current === controller) {
					setCarregando(false);
					busy.current = false;
				}
			}
		},
		[query, endpoint],
	);
	useEffect(() => {
		if (atual.current !== query) {
			atual.current = query;
			lista.current?.scrollTo(0, 0);
			void carregar();
		}
		return () => request.current?.abort();
	}, [query, carregar]);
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
				base + "?" + filtros,
			);
		} catch {}
		window.history.replaceState(null, "", base + "?" + filtros);
	}, [filtros, base, arquivo]);
	function aplicar(e: SubmitEvent<HTMLFormElement>) {
		e.preventDefault();
		const p = new URLSearchParams();
		for (const [k, v] of new FormData(e.currentTarget))
			if (typeof v === "string" && v) p.append(k, v);
		if (!p.has("status")) p.set("status", arquivo ? "todos" : "disponivel");
		setFiltros(p.toString());
		setAvancados(false);
	}
	const params = new URLSearchParams(filtros);
	function semCoordenadas() {
		const p = new URLSearchParams(filtros);
		p.set("localizacao", params.get("localizacao") === "sem" ? "" : "sem");
		setFiltros(p.toString());
		setBounds(null);
	}
	return (
		<div className={`crm-catalog ${mapa ? "" : "crm-catalog-wide"}`}>
			{arquivo && (
				<small className="crm-archive-period">
					{params.get("periodo") === "todos"
						? "Todo o histórico"
						: params.get("periodo") === "personalizado"
							? `Período: ${params.get("data_inicio")} a ${params.get("data_fim")}`
							: "Últimos 5 anos"}{" "}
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
				<button
					type="button"
					aria-expanded={avancados}
					aria-controls="filtros-avancados"
					className="crm-secondary"
					onClick={() => {
						setAvancados(!avancados);
						setMapa(true);
					}}
				>
					Filtros avançados {avancados ? "⌃" : "⌄"}
				</button>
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
				<span aria-live="polite">
					{carregando
						? "Atualizando…"
						: `${resultado.total || 0} ${resultado.total === 1 ? "imóvel" : "imóveis"}${mapa && bounds && params.get("localizacao") !== "sem" ? " nesta região" : ""}`}
				</span>
				<div>
					{mapa && usuario.perfil !== "marketing" && (
						<button
							onClick={() => {
								setBounds(null);
								setVisaoGeral((v) => v + 1);
							}}
						>
							Visão geral
						</button>
					)}
					{usuario.perfil !== "marketing" && (
						<button onClick={semCoordenadas}>
							{params.get("localizacao") === "sem" ? "Ver todos" : "Sem coordenadas"}
						</button>
					)}
					<button
						onClick={() => {
							setMapa(!mapa);
							setAvancados(false);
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
					className="crm-catalog-results"
					aria-label="Imóveis encontrados"
					aria-busy={carregando}
				>
					{erro && (
						<div role="alert" className="crm-notice">
							{erro} <button onClick={() => carregar()}>Tentar novamente</button>
						</div>
					)}
					<div className="crm-compact-grid">
						{resultado.dados.map((i) => (
							<Link className="crm-property" href={`${destino}/${i.id}`} key={i.id}>
								{arquivo && (
									<small className="crm-archive-date">
										{new Date(i.data_evento ?? "").toLocaleDateString("pt-BR", { timeZone: "UTC" })}{" "}
										· {i.origem}
									</small>
								)}
								<div className="crm-property-image">
									{i.foto_capa ? (
										<Image
											src={i.foto_capa}
											alt={i.titulo ?? ""}
											width={400}
											height={240}
											unoptimized
										/>
									) : (
										<div className="crm-no-photo">
											⌂<small>Sem foto</small>
										</div>
									)}
									<TagsImovel imovel={i} />
								</div>
								<div className="crm-property-info">
									<h2 title={tituloImovel(i)}>{tituloImovel(i)}</h2>
									<p className="crm-card-address">{enderecoCard(i)}</p>
									<p className="crm-property-location">
										{[i.bairro, i.cidade].filter(Boolean).join(", ")}
									</p>
									<div className="crm-property-value">
										<PrecosCard imovel={i} />
									</div>
									<div className="crm-card-facts">
										<span>{areaReferencia(i)?.toLocaleString("pt-BR") ?? "—"} m²</span>
										<span>
											{i.quartos ?? "—"} {i.quartos === 1 ? "quarto" : "quartos"}
										</span>
										<span>
											{i.suites ?? "—"} {i.suites === 1 ? "suíte" : "suítes"}
										</span>
										<span>
											{i.banheiros ?? "—"} {i.banheiros === 1 ? "banheiro" : "banheiros"}
										</span>
										{Number(i.vagas_garagem) > 0 && (
											<span>
												{i.vagas_garagem} {i.vagas_garagem === 1 ? "vaga" : "vagas"}
											</span>
										)}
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
						{carregando ? (
							"Carregando imóveis…"
						) : resultado.page < resultado.total_paginas ? (
							<button onClick={() => carregar(resultado.page + 1)}>Carregar mais imóveis</button>
						) : (
							"Você chegou ao fim dos resultados."
						)}
					</div>
				</section>
				{mapa && (
					<aside className="crm-map-pane" aria-label="Mapa de imóveis">
						<MapaImoveis
							mapsKey={usuario.perfil === "marketing" ? "" : mapsKey}
							filtros={filtros}
							onBounds={setBounds}
							restrito={usuario.perfil === "marketing"}
							visaoGeral={visaoGeral}
							endpoint={endpoint}
							destino={destino}
						/>
						{avancados && (
							<section className="crm-filter-overlay" id="filtros-avancados">
								<header>
									<div>
										<small>REFINE SUA BUSCA</small>
										<h2>Filtros avançados</h2>
									</div>
									<button aria-label="Fechar filtros avançados" onClick={() => setAvancados(false)}>
										×
									</button>
								</header>
								<div className="crm-advanced-fields" key={filtros}>
									{arquivo && (
										<fieldset>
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
												].map(([c, n]) => (
													<label key={c}>
														{n}
														<input
															type="date"
															name={c}
															form="filtros-catalogo"
															defaultValue={params.get(c) || ""}
														/>
													</label>
												))}
											</div>
											<small>
												Para um ano, selecione de 01/01 a 31/12 no período personalizado.
											</small>
										</fieldset>
									)}
									{["cidade", "bairro", "estado"].map((c) => (
										<label key={c}>
											{{ cidade: "Cidade", bairro: "Bairro", estado: "UF" }[c]}
											<input form="filtros-catalogo" name={c} defaultValue={params.get(c) || ""} />
										</label>
									))}
									{(
										[
											[
												"tipo_imovel",
												"Tipo",
												catalogo.tipos.map((t) => [t.valor, t.valor.replaceAll("_", " ")]),
											],
											["status", "Status", Object.entries(STATUS)],
											[
												"finalidade",
												"Finalidade",
												[
													["venda", "Venda"],
													["aluguel", "Locação"],
													["temporada", "Temporada"],
												],
											],
											...BOOLEANOS.map(([c, n]) => [
												c,
												n,
												[
													["true", "Sim"],
													["false", "Não"],
												],
											]),
											[
												"localizacao",
												"Localização",
												[
													["com", "Com coordenadas"],
													["sem", "Sem coordenadas"],
												],
											],
										] as [string, string, [string, string][]][]
									).map(([c, n, opts]) => (
										<label key={c}>
											{n}
											<select form="filtros-catalogo" name={c} defaultValue={params.get(c) || ""}>
												{c !== "status" && <option value="">Todos</option>}
												{c === "finalidade" && params.get(c)?.includes("_") && (
													<option value={params.get(c) ?? ""}>
														{params.get(c)?.replaceAll("_", " + ")}
													</option>
												)}
												{opts.map(([v, l]) => (
													<option value={v} key={v}>
														{l}
													</option>
												))}
											</select>
										</label>
									))}
									{FAIXAS.map(([c, n]) => (
										<fieldset key={c}>
											<legend>{n}</legend>
											<div className="crm-range">
												{["min", "max"].map((k) => (
													<input
														form="filtros-catalogo"
														key={k}
														name={`${c}_${k}`}
														type="number"
														min="0"
														step="0.01"
														placeholder={k === "min" ? "De" : "Até"}
														aria-label={`${n} ${k}`}
														defaultValue={params.get(`${c}_${k}`) || ""}
													/>
												))}
											</div>
										</fieldset>
									))}
									{MINIMOS.map(([c, n]) => (
										<label key={c}>
											{n} (mínimo)
											<input
												form="filtros-catalogo"
												name={`${c}_min`}
												type="number"
												min="0"
												defaultValue={params.get(`${c}_min`) || ""}
											/>
										</label>
									))}
									<fieldset className="crm-features-filter">
										<legend>Características</legend>
										{catalogo.dados
											.filter((c) => c.ativo || params.getAll("caracteristicas").includes(c.codigo))
											.map((c) => (
												<label key={c.codigo}>
													<input
														form="filtros-catalogo"
														name="caracteristicas"
														type="checkbox"
														value={c.codigo}
														defaultChecked={params.getAll("caracteristicas").includes(c.codigo)}
													/>
													{c.nome}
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
										}}
									>
										Limpar filtros
									</button>
									<button className="crm-primary" form="filtros-catalogo">
										Aplicar filtros
									</button>
								</footer>
							</section>
						)}
					</aside>
				)}
			</div>
			{!avancados &&
				[...params.entries()]
					.filter(([k]) => k !== "busca")
					.map(([k, v], idx) => (
						<input key={idx} type="hidden" form="filtros-catalogo" name={k} value={v} />
					))}
		</div>
	);
}
