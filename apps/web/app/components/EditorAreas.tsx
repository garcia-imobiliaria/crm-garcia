"use client";

import { useEffect, useRef, useState } from "react";

import { fichaArea } from "@crm/shared";

import { conteudoArea } from "@/lib/balao-area";
import { medidasArea } from "@/lib/medidas-area";

import FichaAreaMapa from "./FichaAreaMapa";
import { carregarGoogle } from "./MapaImoveis";
import PontosArquivo from "./PontosArquivo";
import SeletorBusca from "./SeletorBusca";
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
	async function excluir() {
		if (
			!area ||
			!confirm("Excluir esta área e seu histórico? Os imóveis vinculados permanecerão cadastrados.")
		)
			return;
		const r = await fetch("/api/mapeamento/" + area.id, {
			method: "DELETE",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ confirmar: true, versao: area.versao }),
		});
		if (r.ok) location.assign("/mapeamento");
		else avisar("Área não excluída. Confira a versão e a permissão de edição.");
	}
	const [lista, listar] = useState<FichaArea[]>([]),
		[area, editar] = useState<FichaArea | null>(null),
		[aviso, avisar] = useState(""),
		[mapa, mapear] = useState<google.maps.Map | null>(null);
	const [desenhar, desenho] = useState(false),
		[anterior, guardar] = useState<Ponto[][]>([]),
		[posterior, refazer] = useState<Ponto[][]>([]);
	const [arquivo, mostrarArquivo] = useState(false);
	const verKml = true;
	const enquadrado = useRef("");
	const [pins, mostrarPins] = useState<
		{ id: string; nome: string; ponto: Ponto; centro: boolean; editavel: boolean }[]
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
	const [ferramentaRua, definirFerramentaRua] = useState<HTMLSpanElement | null>(null);
	const [pinEscolhido, escolherPin] = useState<{
		id?: string;
		nome: string;
		ponto: Ponto;
		centro: boolean;
		editavel: boolean;
	} | null>(null);
	const moldura = useRef<HTMLDivElement>(null);
	const [tipo, tipoMapa] = useState("satellite");
	const [editando, modoEdicao] = useState(false);
	const [zoom, lerZoom] = useState(15);
	const centralizado = useRef(false);
	useEffect(() => {
		if (!mapa) return;
		const centro = pins.find((p) => p.centro);
		if (centro && !centralizado.current) {
			mapa.setCenter({ lng: centro.ponto[0], lat: centro.ponto[1] });
			mapa.setZoom(15);
			centralizado.current = true;
		}

		const exibidos = [...pins, ...(pinEscolhido && !pinEscolhido.id ? [pinEscolhido] : [])];
		const marcadores = exibidos.map((pin) => {
			const marcador = new google.maps.Marker({
				map: mapa,
				title: pin.nome || "Novo pin",
				position: { lng: pin.ponto[0], lat: pin.ponto[1] },
				icon: {
					url:
						"data:image/svg+xml," +
						encodeURIComponent(
							'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="32"><path d="M12 31C9 23 2 18 2 12a10 10 0 1120 0c0 6-7 12-10 19" fill="' +
								(pin.centro ? "#338948" : "#d32f2f") +
								'" stroke="white" stroke-width="2"/>' +
								(pin.centro ?
									'<path d="m12 5 2 4 5 1-3.5 3.5.8 5-4.3-2.4-4.3 2.4.8-5L5 10l5-1z" fill="white"/>'
								:	'<circle cx="12" cy="12" r="4" fill="white"/>') +
								"</svg>",
						),
					scaledSize: new google.maps.Size(24, 32),
					anchor: new google.maps.Point(12, 31),
					labelOrigin: new google.maps.Point(12, -8),
				},
				label:
					pin.nome ?
						{ text: pin.nome, className: "crm-pin-titulo", color: "white", fontSize: "12px" }
					:	undefined,
			});
			marcador.addListener("click", () => {
				escolherPin(pin);
				nomearPin(pin.nome);
				editar(null);
				balao.current?.close();
				balao.current = null;
			});
			return marcador;
		});
		const canvas = mapa.getDiv();
		let inicio: { x: number; y: number } | null = null;
		const pressionar = (evento: PointerEvent) => {
			inicio = { x: evento.clientX, y: evento.clientY };
		};
		const soltar = (evento: PointerEvent) => {
			if (
				!inicio ||
				evento.button !== 0 ||
				Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y) > 5
			)
				return;
			if ((evento.target as Element)?.closest(".gm-style-iw,button,a")) return;
			if (desenhar || editando || modoPin) return;
			if (balao.current) {
				balao.current.close();
				balao.current = null;
			} else editar(null);
		};
		canvas.addEventListener("pointerdown", pressionar, true);
		canvas.addEventListener("pointerup", soltar, true);
		const mudarZoom = mapa.addListener("zoom_changed", () => lerZoom(mapa.getZoom() ?? 15));
		const direito = mapa.addListener("rightclick", () => {
			if (desenhar) {
				desenho(false);
				editar(null);
			}
		});
		mapa.setOptions({ draggableCursor: desenhar || modoPin ? "crosshair" : null });

		const evento =
			modoPin ?
				mapa.addListener("click", (evento: google.maps.MapMouseEvent) => {
					if (!evento.latLng) return;
					marcarPin(false);
					editar(null);
					nomearPin("");
					escolherPin({
						nome: "",
						ponto: [evento.latLng.lng(), evento.latLng.lat()],
						centro: false,
						editavel: true,
					});
				})
			:	undefined;
		return () => {
			evento?.remove();
			canvas.removeEventListener("pointerdown", pressionar, true);
			canvas.removeEventListener("pointerup", soltar, true);
			mudarZoom.remove();
			direito.remove();
			marcadores.forEach((marcador) => {
				google.maps.event.clearInstanceListeners(marcador);
				marcador.setMap(null);
			});
		};
	}, [mapa, pins, modoPin, pinEscolhido, desenhar, editando]);
	function resumo(item: FichaArea, pos: google.maps.LatLng | null) {
		if (!mapa) return;
		balao.current?.close();
		const info = new google.maps.InfoWindow({ disableAutoPan: true, headerDisabled: true });
		balao.current = info;
		const caixa = conteudoArea(item, () => {
			info.close();
			if (balao.current === info) balao.current = null;
		});
		info.setContent(caixa);
		info.setPosition(pos ?? { lng: item.pontos[0]![0], lat: item.pontos[0]![1] });
		info.addListener("closeclick", () => {
			if (balao.current === info) balao.current = null;
		});
		info.open({ map: mapa });
	}
	const painel = useRef<HTMLDivElement>(null);
	async function carregar() {
		const r = await fetch("/api/mapeamento", { cache: "no-store" });
		if (!r.ok) throw Error("Falha ao carregar áreas.");
		const json = await r.json();
		const itens = fichaArea.array().parse(json.dados);
		listar(itens);
		const params = new URLSearchParams(location.search);
		const escolhido = itens.find((x) => x.id === params.get("area"));
		if (params.get("vinculoPendente"))
			avisar("Imóvel criado. Selecione-o em Imóveis vinculados para concluir o vínculo.");
		if (escolhido) {
			if (escolhido.negociada) mostrarArquivo(true);
			editar(escolhido);
			if (params.get("editar") === "1" && escolhido.editavel)
				location.replace("/mapeamento/" + escolhido.id + "/editar");
		}
	}
	useEffect(() => {
		const atualizar = () => void carregar().catch((e) => avisar(String(e)));
		atualizar();
		window.addEventListener("areas-importadas", atualizar);
		return () => window.removeEventListener("areas-importadas", atualizar);
	}, []);
	function selecionar(item: FichaArea) {
		editar(item);
		guardar([]);
		refazer([]);
		escolherPin(null);
		modoEdicao(false);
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
		if (!painel.current || new URLSearchParams(location.search).get("editar") === "1") return;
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
							mapTypeControl: false,
							fullscreenControl: false,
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
				const rad = Math.PI / 180,
					dy =
						(Math.log(Math.tan(Math.PI / 4 + (b.lat * rad) / 2)) -
							Math.log(Math.tan(Math.PI / 4 + (a.lat * rad) / 2))) /
						rad;
				let ang = (Math.atan2(-dy, b.lng - a.lng) * 180) / Math.PI;
				if (ang > 90) ang -= 180;
				if (ang < -90) ang += 180;
				const font = Math.min(12, Math.max(6, zoom - 8)) * 1.1,
					dist = lados[i - 1]!.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " m";
				const orientacao = area.pontos.reduce((total, atual, indice) => {
					const proximo = area.pontos[(indice + 1) % area.pontos.length]!;
					return total + atual[0] * proximo[1] - proximo[0] * atual[1];
				}, 0);
				const horizontal = b.lng - a.lng,
					comprimento = Math.hypot(horizontal, dy) || 1;
				const deslocamento = (360 / (256 * 2 ** zoom)) * (font + 8);
				const sinal = orientacao >= 0 ? 1 : -1;
				const longitude = (a.lng + b.lng) / 2 + ((sinal * dy) / comprimento) * deslocamento;
				const latitude =
					(a.lat + b.lat) / 2 -
					((sinal * horizontal) / comprimento) *
						deslocamento *
						Math.cos(((a.lat + b.lat) / 2) * rad);
				const svg =
					'<svg xmlns="http://www.w3.org/2000/svg" width="110" height="110"><g transform="rotate(' +
					ang +
					' 55 55)"><rect x="16" y="43" width="78" height="22" rx="3" fill="black" fill-opacity="0.5"/><text x="55" y="59" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="' +
					font +
					'" stroke="#493400" stroke-width="2.5" paint-order="stroke" fill="white">' +
					dist +
					"</text></g></svg>";
				vertices.push(
					new google.maps.Marker({
						map: mapa,
						position: { lat: latitude, lng: longitude },
						icon: {
							url: "data:image/svg+xml," + encodeURIComponent(svg),
							anchor: new google.maps.Point(55, 55),
						},
						clickable: false,
						zIndex: 2,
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
		for (const item of [
			...lista.filter((x) => x.id !== area?.id && (arquivo || !x.negociada)),
			...(area ? [area] : []),
		]) {
			if (item.pontos.length < 3 || (item === area && desenhar)) continue;
			const ativo = item === area;
			const poly = new google.maps.Polygon({
				map: mapa,
				paths: item.pontos.map(([lng, lat]) => ({ lat, lng })),
				strokeColor: item.ficha?.linha ?? item.cor,
				fillColor: item.cor,
				fillOpacity: item.opacidade / 100,
				editable: false,
				clickable: !desenhar,
			});
			objetos.push(poly);
			eventos.push(
				poly.addListener("click", (e: google.maps.PolyMouseEvent) => {
					selecionar(item);
					resumo(item, e.latLng);
				}),
			);
			if (ativo && editando) {
				for (const [i, [lng, lat]] of item.pontos.entries()) {
					const m = new google.maps.Marker({
						map: mapa,
						position: { lat, lng },
						draggable: true,
						icon: {
							path: google.maps.SymbolPath.CIRCLE,
							scale: 5,
							fillColor: "#fff",
							fillOpacity: 1,
							strokeColor: item.cor,
							strokeWeight: 2,
						},
					});
					vertices.push(m);
					m.addListener("dragend", (e: google.maps.MapMouseEvent) => {
						if (e.latLng)
							pontos(item.pontos.map((p, k) => (k === i ? [e.latLng!.lng(), e.latLng!.lat()] : p)));
					});
				}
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
	}, [mapa, area, lista, desenhar, anterior, editando, zoom, arquivo]);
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

	async function gravarPin(evento: React.SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		if (!pinEscolhido?.editavel || !nomePin.trim() || salvando.current) return;
		salvando.current = true;
		try {
			const resposta = await fetch(
				"/api/mapeamento/pins" + (pinEscolhido.id ? "/" + pinEscolhido.id : ""),
				{
					method: pinEscolhido.id ? "PUT" : "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ nome: nomePin.trim(), ponto: pinEscolhido.ponto }),
				},
			);
			if (!resposta.ok) throw Error("Não foi possível salvar o pin.");
			await carregarPins();
			escolherPin(null);
			avisar("Pin salvo.");
		} catch (erro) {
			avisar(String(erro));
		} finally {
			salvando.current = false;
		}
	}
	async function apagarPin() {
		if (!pinEscolhido?.id || !pinEscolhido.editavel || !confirm("Excluir este pin de localização?"))
			return;
		try {
			const resposta = await fetch("/api/mapeamento/pins/" + pinEscolhido.id, {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ confirmar: true }),
			});
			if (!resposta.ok) throw Error("Não foi possível excluir o pin.");
			escolherPin(null);
			await carregarPins();
			avisar("Pin excluído.");
		} catch (erro) {
			avisar(String(erro));
		}
	}
	return (
		<section className="crm-mapping-card">
			<div ref={moldura} className="crm-mapa-moldura">
				<header className="crm-mapping-tools crm-ferramentas-mapa">
					{["roadmap", "satellite"].map((tipoItem) => (
						<button
							type="button"
							key={tipoItem}
							aria-pressed={tipo === tipoItem}
							onClick={() => {
								tipoMapa(tipoItem);
								mapa?.setMapTypeId(tipoItem);
							}}
						>
							{tipoItem === "roadmap" ? "Mapa" : "Satélite"}
						</button>
					))}
					<button
						type="button"
						title="Desenhar nova área"
						aria-label="Desenhar nova área"
						aria-pressed={desenhar}
						onClick={() => {
							if (desenhar) {
								desenho(false);
								editar(null);
								return;
							}
							marcarPin(false);
							balao.current?.close();
							selecionar(nova());
							desenho(true);
							avisar("");
						}}
					>
						<svg width="22" height="22" viewBox="0 0 24 18" aria-hidden="true">
							<rect x="1" y="3" width="22" height="12" rx="2" fill="none" stroke="currentColor" />
							<path d="M5 3v6m4-6v4m4-4v6m4-6v4" stroke="currentColor" />
						</svg>
					</button>
					<button
						type="button"
						title="Adicionar pin"
						aria-label="Adicionar pin"
						aria-pressed={modoPin}
						onClick={() => {
							desenho(false);
							modoEdicao(false);
							marcarPin(!modoPin);
							escolherPin(null);
						}}
					>
						<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
							<path
								fill="none"
								stroke="currentColor"
								strokeWidth="2"
								d="M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13Z"
							/>
							<circle cx="12" cy="9" r="2" fill="currentColor" />
						</svg>
					</button>
					<button
						type="button"
						title={editando ? "Salvar polígono" : "Editar polígono"}
						aria-label={editando ? "Salvar polígono" : "Editar polígono"}
						aria-pressed={editando}
						disabled={!area?.editavel || desenhar}
						onClick={() => {
							if (editando) void salvar();
							else {
								marcarPin(false);
								modoEdicao(true);
							}
						}}
					>
						{editando ?
							"✓"
						:	<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
								<path
									d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14Z"
									fill="none"
									stroke="currentColor"
									strokeWidth="2"
								/>
							</svg>
						}
					</button>
					<span ref={definirFerramentaRua} className="crm-rua-ferramenta" />
					<button
						type="button"
						title="Exibir arquivos"
						aria-label="Exibir arquivos"
						aria-pressed={arquivo}
						onClick={() => {
							mostrarArquivo(!arquivo);
							if (arquivo && area?.negociada) {
								balao.current?.close();
								editar(null);
							}
						}}
					>
						<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
							<path
								d="M3 4h18v5H3zM5 9v12h14V9M9 13h6"
								fill="none"
								stroke="currentColor"
								strokeWidth="2"
							/>
						</svg>
					</button>
				</header>
				<button
					type="button"
					className="crm-mapa-fullscreen"
					title="Expandir ou minimizar mapa"
					aria-label="Tela cheia"
					onClick={() => {
						if (document.fullscreenElement) void document.exitFullscreen();
						else void moldura.current?.requestFullscreen();
					}}
				>
					<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
						<path
							d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
						/>
					</svg>
				</button>
				<div ref={painel} className="crm-mapping-canvas" aria-label="Mapa das áreas" />
				{mapa && <VistaRua mapa={mapa} ferramenta={ferramentaRua} />}
				{arquivo && mapa && <PontosArquivo mapa={mapa} />}
			</div>
			<div className="crm-mapa-seletor">
				<SeletorBusca
					label="Selecione a área"
					valor={pinEscolhido?.id ?? area?.id ?? pins[0]?.id ?? ""}
					opcoes={[...pins, ...lista.filter((item) => arquivo || !item.negociada)].map((item) => ({
						value: item.id,
						label: item.nome,
					}))}
					onChange={(valor) => {
						const pin = pins.find((item) => item.id === valor);
						balao.current?.close();
						balao.current = null;
						if (pin) {
							editar(null);
							escolherPin(pin);
							nomearPin(pin.nome);
							mapa?.setCenter({ lng: pin.ponto[0], lat: pin.ponto[1] });
							mapa?.setZoom(16);
						} else {
							const item = lista.find((item) => item.id === valor);
							if (item) focar(item);
						}
					}}
					placeholder="Pesquisar área ou pin"
				/>
			</div>
			{aviso && <p role="status">{aviso}</p>}
			{pinEscolhido && (
				<form className="crm-sheet crm-pin-ficha" onSubmit={gravarPin}>
					<header>
						<h2>{pinEscolhido.id ? pinEscolhido.nome : "Novo pin"}</h2>
						<button
							type="button"
							className="crm-area-fechar"
							aria-label="Fechar pin"
							onClick={() => escolherPin(null)}
						>
							×
						</button>
					</header>
					<label>
						Nome do pin
						<input
							required
							maxLength={200}
							autoFocus={!pinEscolhido.id}
							disabled={!pinEscolhido.editavel}
							value={nomePin}
							onChange={(evento) => nomearPin(evento.target.value)}
						/>
					</label>
					{pinEscolhido.editavel && (
						<div className="crm-pin-acoes">
							<button type="submit" className="crm-primary">
								Salvar pin
							</button>
							{pinEscolhido.id && (
								<button type="button" className="crm-danger" onClick={() => void apagarPin()}>
									Excluir pin
								</button>
							)}
						</div>
					)}
				</form>
			)}
			{!desenhar && (
				<FichaAreaMapa
					key={area ? area.id + ":" + area.versao : "vazio"}
					area={
						area ?? {
							id: "",
							versao: 0,
							nome: "Nenhuma área selecionada",
							pontos: [],
							cor: "#ff0000",
							opacidade: 100,
							pasta: "",
							compartilhada: false,
							editavel: false,
						}
					}
					fechar={() => {
						balao.current?.close();
						balao.current = null;
						editar(null);
						modoEdicao(false);
					}}
					excluir={() => void excluir()}
				/>
			)}
			{entrada && area?.editavel && (
				<button type="button" onClick={() => void salvar(true)}>
					Confirmar importação
				</button>
			)}
		</section>
	);
}
