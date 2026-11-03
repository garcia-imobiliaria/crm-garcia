"use client";

import { useEffect, useRef, useState } from "react";

import { fichaArea } from "@crm/shared";

import { exportarAreas } from "@/lib/kml-area";
import { medidasArea, resumoMedidas } from "@/lib/medidas-area";

import { carregarGoogle } from "./MapaImoveis";
import PontosArquivo from "./PontosArquivo";
import VinculosArea from "./VinculosArea";
import VistaRua from "./VistaRua";

import type { FichaArea } from "@crm/shared";

type Ponto = [number, number];
export type Importada = {
	nome: string;
	pontos: Ponto[];
	ficha?: FichaArea["ficha"];
	id?: string;
	pasta?: string;
	cor?: string;
	opacidade?: number;
};
const nova = (): FichaArea => ({
	id: crypto.randomUUID(),
	versao: 0,
	nome: "",
	pasta: "",
	pontos: [],
	cor: "#ff0000",
	opacidade: 100,
	compartilhada: false,
	editavel: true,
});
export default function EditorAreas({
	entrada,
	previas,
	referencias,
	escolherPrevia,
}: {
	entrada: Importada | null;
	previas: Importada[];
	referencias: { nome: string; ponto: Ponto }[];
	escolherPrevia: (item: Importada) => void;
}) {
	const [lista, listar] = useState<FichaArea[]>([]),
		[area, editar] = useState<FichaArea | null>(null),
		[aviso, avisar] = useState(""),
		[mapa, mapear] = useState<google.maps.Map | null>(null),
		[revisoes, historico] = useState<string[]>([]);
	const [desenhar, desenho] = useState(false),
		[anterior, guardar] = useState<Ponto[][]>([]),
		[posterior, refazer] = useState<Ponto[][]>([]);
	const [arquivo, mostrarArquivo] = useState(false);
	const verKml = true;
	const enquadrado = useRef("");
	const [pins, mostrarPins] = useState<
		{ id: string; nome: string; ponto: Ponto; centro: boolean }[]
	>([]);
	const [modoPin, marcarPin] = useState(false),
		[nomePin, nomearPin] = useState("");
	const balao = useRef<google.maps.InfoWindow | null>(null);
	const salvando = useRef(false);
	async function carregarPins() {
		const r = await fetch("/api/mapeamento/pins");
		if (!r.ok) throw Error("Falha ao carregar pins");
		mostrarPins((await r.json()).dados);
	}
	useEffect(() => {
		void carregarPins().catch((e) => avisar(String(e)));
	}, []);
	const centralizado = useRef(false);
	useEffect(() => {
		if (!mapa) return;
		const centro = pins.find((p) => p.centro);
		if (centro && !centralizado.current) {
			mapa.setCenter({ lng: centro.ponto[0], lat: centro.ponto[1] });
			mapa.setZoom(15);
			centralizado.current = true;
		}
		const marcadores = pins.map(
			(p) =>
				new google.maps.Marker({
					map: mapa,
					title: p.nome,
					position: { lng: p.ponto[0], lat: p.ponto[1] },
				}),
		);
		const fechar = mapa.addListener("click", () => balao.current?.close());
		const evento =
			modoPin ?
				mapa.addListener("click", async (e: google.maps.MapMouseEvent) => {
					if (!e.latLng || !nomePin.trim()) return;
					marcarPin(false);
					try {
						const r = await fetch("/api/mapeamento/pins", {
							method: "POST",
							headers: { "Content-Type": "application/json" },
							body: JSON.stringify({ nome: nomePin, ponto: [e.latLng.lng(), e.latLng.lat()] }),
						});
						if (!r.ok) throw Error("Falha ao salvar o pin.");
						await carregarPins();
						nomearPin("");
						avisar("Pin salvo.");
					} catch (e) {
						avisar(String(e));
					}
				})
			:	undefined;
		return () => {
			evento?.remove();
			fechar.remove();
			marcadores.forEach((m) => m.setMap(null));
		};
	}, [mapa, pins, modoPin, nomePin]);
	function resumo(item: FichaArea, pos: google.maps.LatLng | null) {
		if (!mapa) return;
		balao.current?.close();
		const info = new google.maps.InfoWindow();
		balao.current = info;
		const caixa = document.createElement("div");
		caixa.className = "crm-balao-area";
		const titulo = document.createElement("strong");
		titulo.textContent = item.nome;
		caixa.append(titulo);
		const m = medidasArea(item.pontos),
			f = item.ficha ?? {},
			moeda = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
		for (const [rotulo, dado] of [
			["Proprietário", f.proprietario],
			["Captador", f.captador],
			["Valor", f.valor != null ? moeda(f.valor) : null],
			["Área", m.area.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " m²"],
			[
				"Lados",
				m.lados
					.map((x) => x.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " m")
					.join(" · "),
			],
			["Valor do m²", f.valor != null && m.area ? moeda(f.valor / m.area) : null],
			["Descrição", f.descricao],
		]) {
			const linha = document.createElement("p");
			linha.textContent = rotulo + ": " + (dado || "Não informado");
			caixa.append(linha);
		}
		info.setContent(caixa);
		info.setPosition(pos ?? { lng: item.pontos[0]![0], lat: item.pontos[0]![1] });
		info.open({ map: mapa });
	}
	const painel = useRef<HTMLDivElement>(null);
	async function carregar() {
		const r = await fetch("/api/mapeamento", { cache: "no-store" });
		if (!r.ok) throw Error("Falha ao carregar áreas.");
		const json = await r.json();
		listar(fichaArea.array().parse(json.dados));
	}
	useEffect(() => {
		void carregar().catch((e) => avisar(String(e)));
	}, []);
	function selecionar(item: FichaArea) {
		editar(item);
		guardar([]);
		refazer([]);
		historico([]);
		desenho(false);
	}
	useEffect(() => {
		if (!entrada) return;
		const iguais = lista.filter(
			(item) => JSON.stringify(item.pontos) === JSON.stringify(entrada.pontos),
		);
		const base =
			lista.find((item) => item.id === entrada.id) ?? (iguais.length === 1 ? iguais[0] : undefined);
		selecionar({
			...(base ?? nova()),
			...entrada,
			ficha: { ...base?.ficha, ...entrada.ficha },
			id: base?.id ?? crypto.randomUUID(),
		});
		avisar(
			base ?
				"Compare a proposta com o cadastro antes de salvar."
			:	"Revise a área importada. Para atualizar um cadastro existente, escolha-o abaixo.",
		);
	}, [entrada]);
	useEffect(() => {
		if (!painel.current) return;
		let cancelado = false;
		const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
		if (!key) {
			avisar("Configure a chave de mapas para abrir o editor geográfico.");
			return;
		}
		void carregarGoogle(key)
			.then(async (mapas) => {
				const lib = await mapas.importLibrary("maps");
				if (!cancelado && painel.current)
					mapear(
						new lib.Map(painel.current, {
							center: { lat: -7.1, lng: -34.85 },
							zoom: 15,
							mapTypeId: "satellite",
							mapTypeControlOptions: { mapTypeIds: ["roadmap", "satellite"] },
							tilt: 0,
							streetViewControl: false,
							cameraControl: false,
						}),
					);
			})
			.catch((e) => avisar(String(e)));
		return () => {
			cancelado = true;
		};
	}, []);
	useEffect(() => {
		if (!mapa) return;
		const objetos: (google.maps.Polygon | google.maps.Marker)[] = [];
		const limites = new google.maps.LatLngBounds();
		for (const item of lista) for (const [lng, lat] of item.pontos) limites.extend({ lng, lat });
		if (verKml) {
			for (const item of previas) {
				const paths = item.pontos.map(([lng, lat]) => ({ lng, lat }));
				paths.forEach((p) => limites.extend(p));
				if (
					lista.some(
						(x) => x.id === item.id || JSON.stringify(x.pontos) === JSON.stringify(item.pontos),
					)
				)
					continue;
				const poly = new google.maps.Polygon({
					map: mapa,
					paths,
					strokeColor: item.ficha?.linha ?? item.cor ?? "#ff0000",
					strokeWeight: 2,
					fillColor: item.cor ?? "#29638b",
					fillOpacity: (item.opacidade ?? 30) / 100,
					clickable: !desenhar,
				});
				poly.addListener("click", () => escolherPrevia(item));
				objetos.push(poly);
			}
			for (const item of referencias) {
				const [lng, lat] = item.ponto;
				limites.extend({ lng, lat });
				objetos.push(
					new google.maps.Marker({
						map: mapa,
						position: { lng, lat },
						title: item.nome,
						clickable: false,
					}),
				);
			}
		}
		const chave = limites.isEmpty() ? "" : limites.toUrlValue();
		if (!centralizado.current && chave && enquadrado.current !== chave) {
			enquadrado.current = chave;
			mapa.fitBounds(limites, 45);
		}
		return () =>
			objetos.forEach((x) => {
				google.maps.event.clearInstanceListeners(x);
				x.setMap(null);
			});
	}, [mapa, lista, previas, referencias, verKml, desenhar, escolherPrevia]);
	function pontos(novos: Ponto[]) {
		if (!area) return;
		guardar([...anterior.slice(-49), area.pontos]);
		refazer([]);
		editar({ ...area, pontos: novos });
	}
	useEffect(() => {
		if (!mapa) return;
		const vertices: google.maps.Marker[] = [];
		let linha: google.maps.Polyline | undefined;
		if (area) {
			const path = area.pontos.map(([lng, lat]) => ({ lat, lng }));
			if (desenhar)
				linha = new google.maps.Polyline({
					map: mapa,
					path,
					strokeColor: "#fbbc04",
					strokeWeight: 4,
					clickable: false,
				});
			const lados = medidasArea(area.pontos).lados;
			for (let i = 1; i < (desenhar ? path.length : path.length + 1) && path.length >= 2; i++) {
				const a = path[i - 1]!,
					b = path[i % path.length]!;
				vertices.push(
					new google.maps.Marker({
						map: mapa,
						position: { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 },
						clickable: false,
						icon: {
							path: google.maps.SymbolPath.CIRCLE,
							scale: 0,
							labelOrigin: new google.maps.Point(0, -14),
						},
						label: {
							text:
								lados[i - 1]!.toLocaleString("pt-BR", {
									minimumFractionDigits: 2,
									maximumFractionDigits: 2,
								}) + " m",
							className: "crm-medida-lado",
						},
					}),
				);
			}
		}
		if (desenhar && area)
			for (const [indice, [lng, lat]] of area.pontos.entries()) {
				vertices.push(
					new google.maps.Marker({
						map: mapa,
						position: { lat, lng },
						clickable: area.pontos.length >= 3 && indice < area.pontos.length - 1,
						icon: {
							path: google.maps.SymbolPath.CIRCLE,
							scale: 5,
							fillColor: "#ffffff",
							fillOpacity: 1,
							strokeColor: "white",
							strokeWeight: 2,
						},
					}),
				);
			}
		if (desenhar && area && area.pontos.length >= 3) {
			// Os marcadores são adicionados após as etiquetas.
			for (const vertice of vertices.slice(vertices.length - area.pontos.length, -1))
				vertice.addListener("click", () => void salvar(true));
		}
		const objetos: google.maps.Polygon[] = [];
		const eventos: google.maps.MapsEventListener[] = [];
		for (const item of [...lista.filter((x) => x.id !== area?.id), ...(area ? [area] : [])]) {
			if (item.pontos.length < 3 || (item === area && desenhar)) continue;
			const ativo = item === area;
			const poly = new google.maps.Polygon({
				map: mapa,
				paths: item.pontos.map(([lng, lat]) => ({ lat, lng })),
				strokeColor: item.ficha?.linha ?? item.cor,
				fillColor: item.cor,
				fillOpacity: item.opacidade / 100,
				editable: ativo && item.editavel && !desenhar,
				clickable: !desenhar,
			});
			objetos.push(poly);
			eventos.push(
				poly.addListener("click", (e: google.maps.PolyMouseEvent) => {
					selecionar(item);
					resumo(item, e.latLng);
				}),
			);
			if (ativo) {
				const path = poly.getPath();
				const mudar = () => pontos(path.getArray().map((pos) => [pos.lng(), pos.lat()]));
				for (const tipo of ["insert_at", "remove_at", "set_at"])
					eventos.push(path.addListener(tipo, mudar));
			}
		}
		if (desenhar && area?.editavel)
			eventos.push(
				mapa.addListener("click", (evento: google.maps.MapMouseEvent) => {
					if (evento.latLng) pontos([...area.pontos, [evento.latLng.lng(), evento.latLng.lat()]]);
				}),
			);
		return () => {
			linha?.setMap(null);
			vertices.forEach((x) => {
				google.maps.event.clearInstanceListeners(x);
				x.setMap(null);
			});
			eventos.forEach((x) => x.remove());
			objetos.forEach((x) => x.setMap(null));
		};
	}, [mapa, area, lista, desenhar, anterior]);
	async function salvar(fechando = false) {
		if (!area) return;
		if ((!fechando && !area.nome.trim()) || area.pontos.length < 3) {
			avisar("Informe o nome e marque pelo menos três pontos no mapa.");
			return;
		}
		if (salvando.current) return;
		salvando.current = true;
		const dados = { ...area, nome: area.nome.trim() || "Nova área" };
		try {
			const r = await fetch("/api/mapeamento", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(dados),
			});
			const json = await r.json();
			if (!r.ok) throw Error(json.mensagem);
			selecionar({ ...dados, versao: json.versao });
			await carregar();
			avisar("Área salva.");
		} catch (e) {
			avisar(String(e));
		} finally {
			salvando.current = false;
		}
	}
	function focar(item: FichaArea) {
		selecionar(item);
		if (mapa && item.pontos.length) {
			const bounds = new google.maps.LatLngBounds();
			item.pontos.forEach(([lng, lat]) => bounds.extend({ lat, lng }));
			google.maps.event.addListenerOnce(mapa, "idle", () => {
				if ((mapa.getZoom() ?? 0) > 18) mapa.setZoom(18);
			});
			mapa.fitBounds(bounds, 100);
		}
	}
	return (
		<section className="crm-mapping-card">
			<header className="crm-mapping-tools">
				<h2>Mapa das áreas</h2>
				<button
					title="Desenhar nova área"
					aria-label="Desenhar nova área"
					onClick={() => {
						marcarPin(false);
						balao.current?.close();
						selecionar(nova());
						desenho(true);
						avisar("");
					}}
				>
					<svg width="22" height="20" viewBox="0 0 24 18" aria-hidden="true">
						<rect x="1" y="3" width="22" height="12" rx="2" fill="none" stroke="currentColor" />
						<path d="M5 3v6m4-6v4m4-4v6m4-6v4" stroke="currentColor" />
					</svg>
				</button>
				<button
					onClick={() => {
						desenho(false);
						marcarPin(!modoPin);
					}}
				>
					Adicionar pin
				</button>
				<label className="crm-mapa-toggle">
					<input
						role="switch"
						type="checkbox"
						checked={arquivo}
						onChange={(e) => mostrarArquivo(e.target.checked)}
					/>{" "}
					Mostrar Arquivo
				</label>
			</header>
			{modoPin && (
				<label>
					Nome do pin <input value={nomePin} onChange={(e) => nomearPin(e.target.value)} /> Depois
					de nomear, clique no endereço no mapa.
				</label>
			)}
			<div ref={painel} className="crm-mapping-canvas" aria-label="Mapa das áreas" />
			{mapa && <VistaRua mapa={mapa} />}
			{arquivo && mapa && <PontosArquivo mapa={mapa} />}
			{desenhar && (
				<p role="status">
					Clique nos cantos do terreno. Para salvar, clique novamente no primeiro ponto.{" "}
					{area?.pontos.length ?? 0} vértices marcados.
					<button
						onClick={() => {
							desenho(false);
							editar(null);
						}}
					>
						Cancelar medição
					</button>
				</p>
			)}
			<p role="status">{aviso}</p>
			<h3>Áreas cadastradas ({lista.length})</h3>
			<button disabled={!lista.length} onClick={() => exportarAreas(lista)}>
				Exportar áreas cadastradas
			</button>
			<label>
				Ir para uma área{" "}
				<select
					value={area?.versao ? area.id : ""}
					onChange={(e) => {
						const item = lista.find((x) => x.id === e.target.value);
						if (item) focar(item);
					}}
				>
					<option value="">Selecione uma área</option>
					{lista.map((item) => (
						<option key={item.id} value={item.id}>
							{item.pasta && item.pasta + " / "}
							{item.nome}
						</option>
					))}
				</select>
			</label>
			{area && (
				<fieldset className="crm-ficha-mapeamento">
					<legend>Ficha da área</legend>
					<p>Medidas aproximadas · {resumoMedidas(area.pontos)}</p>
					<details>
						<summary>Medidas dos lados</summary>
						{medidasArea(area.pontos).lados.map((lado, indice) => (
							<p key={indice}>
								Lado {indice + 1} · {lado.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m
							</p>
						))}
					</details>
					{!desenhar && (
						<div className="crm-mapa-dados">
							{(["proprietario", "captador", "descricao"] as const).map((campo, indice) => (
								<label key={campo}>
									{["Proprietário", "Captador", "Descrição"][indice]}
									<input
										disabled={!area.editavel}
										value={area.ficha?.[campo] ?? ""}
										onChange={(e) =>
											editar({ ...area, ficha: { ...area.ficha, [campo]: e.target.value } })
										}
									/>
								</label>
							))}
							<label>
								Valor (R$)
								<input
									type="number"
									min="0"
									step=".01"
									disabled={!area.editavel}
									value={area.ficha?.valor ?? ""}
									onChange={(e) =>
										editar({
											...area,
											ficha: {
												...area.ficha,
												valor: e.target.value ? Number(e.target.value) : undefined,
											},
										})
									}
								/>
							</label>
						</div>
					)}
					{area.versao > 0 && <VinculosArea area={area} />}
					{entrada && area.editavel && (
						<label>
							Comparar com área existente{" "}
							<select
								defaultValue=""
								onChange={(e) => {
									const base = lista.find((x) => x.id === e.target.value);
									if (base)
										selecionar({
											...base,
											...entrada,
											ficha: { ...base?.ficha, ...entrada.ficha },
											id: base?.id ?? crypto.randomUUID(),
										});
								}}
							>
								<option value="">Escolha uma área</option>
								{lista
									.filter((x) => x.editavel)
									.map((x) => (
										<option key={x.id} value={x.id}>
											{x.nome}
										</option>
									))}
							</select>
						</label>
					)}
					{entrada && lista.some((x) => x.id === area.id) && (
						<p>
							Cadastro atual: {lista.find((x) => x.id === area.id)?.nome} ·{" "}
							{lista.find((x) => x.id === area.id)?.pontos.length} vértices. Proposta: {area.nome} ·{" "}
							{area.pontos.length} vértices.
						</p>
					)}
					{entrada && area.versao > 0 && (
						<details>
							<summary>Conferir coordenadas anteriores e recebidas</summary>
							<div className="grid grid-cols-2 gap-3">
								<div>
									Cadastro atual
									<pre>
										{lista
											.find((x) => x.id === area.id)
											?.pontos.map((p) => p.join(", "))
											.join("\n")}
									</pre>
								</div>
								<div>
									Recebido no KML<pre>{entrada.pontos.map((p) => p.join(", ")).join("\n")}</pre>
								</div>
							</div>
							<button
								onClick={() => {
									const antigo = lista.find((x) => x.id === area.id);
									if (antigo) {
										selecionar(antigo);
										avisar("Cadastro anterior mantido.");
									}
								}}
							>
								Manter cadastro anterior
							</button>
						</details>
					)}
					<label>
						Nome da área{" "}
						<input
							maxLength={200}
							disabled={!area.editavel}
							value={area.nome}
							onChange={(e) => editar({ ...area, nome: e.target.value })}
						/>
					</label>
					<label>
						Pasta{" "}
						<input
							disabled={!area.editavel}
							value={area.pasta}
							onChange={(e) => editar({ ...area, pasta: e.target.value })}
						/>
					</label>
					{!desenhar && (
						<div className="crm-mapa-estilo">
							<label>
								Cor{" "}
								<input
									type="color"
									disabled={!area.editavel}
									value={area.cor}
									onChange={(e) =>
										editar({
											...area,
											cor: e.target.value,
											ficha: { ...area.ficha, linha: e.target.value },
										})
									}
								/>
							</label>
							<label>
								Opacidade {area.opacidade}%{" "}
								<input
									type="range"
									disabled={!area.editavel}
									value={area.opacidade}
									onChange={(e) => editar({ ...area, opacidade: Number(e.target.value) })}
								/>
							</label>
						</div>
					)}
					<label>
						<input
							type="checkbox"
							disabled={!area.editavel}
							checked={area.compartilhada}
							onChange={(e) => editar({ ...area, compartilhada: e.target.checked })}
						/>{" "}
						Compartilhar com a equipe
					</label>
					{area.editavel && (
						<div>
							<button
								onClick={() => {
									if (desenhar) void salvar(true);
									else desenho(true);
								}}
							>
								{desenhar ? "Concluir desenho" : "Adicionar vértices"}
							</button>{" "}
							<button
								disabled={!anterior.length}
								onClick={() => {
									refazer([...posterior, area.pontos]);
									editar({ ...area, pontos: anterior.at(-1)! });
									guardar(anterior.slice(0, -1));
								}}
							>
								Desfazer vértice
							</button>{" "}
							<button
								disabled={!posterior.length}
								onClick={() => {
									guardar([...anterior, area.pontos]);
									editar({ ...area, pontos: posterior.at(-1)! });
									refazer(posterior.slice(0, -1));
								}}
							>
								Refazer vértice
							</button>{" "}
							<button disabled={desenhar} onClick={() => void salvar()}>
								Salvar área
							</button>
						</div>
					)}
					<button onClick={() => editar(null)}>Fechar ficha</button>
					{area.versao > 0 && area.editavel && (
						<button
							onClick={async () => {
								try {
									const r = await fetch("/api/mapeamento/" + area.id + "/historico");
									if (!r.ok) throw Error("Histórico indisponível");
									const json = await r.json();
									historico(
										json.dados.map(
											(x: { versao: number; data: string; dados: FichaArea }) =>
												"Versão " +
												x.versao +
												" · " +
												new Date(x.data).toLocaleString("pt-BR") +
												" · " +
												x.dados.nome +
												" · " +
												x.dados.pontos.length +
												" vértices",
										),
									);
								} catch (e) {
									avisar(String(e));
								}
							}}
						>
							Histórico da área
						</button>
					)}
					{revisoes.map((x) => (
						<p key={x}>{x}</p>
					))}
				</fieldset>
			)}
		</section>
	);
}
