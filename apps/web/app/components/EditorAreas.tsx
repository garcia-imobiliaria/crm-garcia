"use client";

import { useEffect, useRef, useState } from "react";

import { listaPins } from "@crm/shared";

import { fonteMedida, iconeMedida, pontaNorte } from "@/lib/apresentacao-area";
import { conteudoArea } from "@/lib/balao-area";
import { areaGravada, erroMapeamento, listaMapeamento } from "@/lib/mapeamento-client";
import { medidasArea } from "@/lib/medidas-area";

import FichaAreaMapa from "./FichaAreaMapa";
import { carregarGoogle } from "./MapaImoveis";
import PontosArquivo from "./PontosArquivo";
import SeletorBusca from "./SeletorBusca";
import VistaRua from "./VistaRua";

import type { FichaArea } from "@crm/shared";

type Ponto = [number, number];

/**
 * Marcador com conteúdo próprio, ancorado pelo centro do elemento.
 *
 * @param mapa - Mapa onde o marcador aparece.
 * @param posicao - Coordenada do marcador.
 * @param conteudo - Elemento desenhado no lugar do pino padrão.
 * @param opcoes - Opções adicionais do marcador.
 *
 * @returns O marcador já exibido no mapa.
 */
function marcadorCentrado(
	mapa: google.maps.Map,
	posicao: google.maps.LatLngLiteral,
	conteudo: HTMLElement,
	opcoes: google.maps.marker.AdvancedMarkerElementOptions = {},
) {
	return new google.maps.marker.AdvancedMarkerElement({
		map: mapa,
		position: posicao,
		content: conteudo,
		anchorLeft: "-50%",
		anchorTop: "-50%",
		...opcoes,
	});
}

/**
 * Círculo branco usado como alça de vértice.
 *
 * @param borda - Cor da borda.
 *
 * @returns Elemento do vértice.
 */
function alcaVertice(borda: string) {
	const alca = document.createElement("span");
	alca.className = "crm-vertice-area";
	alca.style.borderColor = borda;
	return alca;
}

/**
 * Pino de referência com o nome acima dele.
 *
 * @param nome - Nome exibido; vazio para pino novo.
 * @param centro - Se é o pino central da imobiliária.
 *
 * @returns Elemento do pino.
 */
function conteudoPin(nome: string, centro: boolean) {
	const pino = document.createElement("span");
	pino.className = "crm-pin-mapa";
	if (nome) {
		const titulo = document.createElement("span");
		titulo.className = "crm-pin-titulo";
		titulo.textContent = nome;
		pino.append(titulo);
	}
	const icone = document.createElement("img");
	icone.alt = "";
	icone.width = 24;
	icone.height = 32;
	icone.src = `data:image/svg+xml,${encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="32"><path d="M12 31C9 23 2 18 2 12a10 10 0 1120 0c0 6-7 12-10 19" fill="${
			centro ? "#338948" : "#d32f2f"
		}" stroke="white" stroke-width="2"/>${
			centro ?
				'<path d="m12 5 2 4 5 1-3.5 3.5.8 5-4.3-2.4-4.3 2.4.8-5L5 10l5-1z" fill="white"/>'
			:	'<circle cx="12" cy="12" r="4" fill="white"/>'
		}</svg>`,
	)}`;
	pino.append(icone);
	return pino;
}

/**
 * Etiqueta de medida de um lado, em SVG.
 *
 * @param svg - Desenho da etiqueta.
 *
 * @returns Elemento da etiqueta.
 */
function conteudoMedida(svg: string) {
	const etiqueta = document.createElement("img");
	etiqueta.alt = "";
	etiqueta.width = 110;
	etiqueta.height = 110;
	etiqueta.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
	return etiqueta;
}

/** Área importada de KML ou da ficha, ainda não salva. */
export interface Importada {
	nome: string;
	pontos: Ponto[];
	ficha?: FichaArea["ficha"];
	id?: string;
	pasta?: string;
	cor?: string;
	opacidade?: number;
}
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

/** Editor geográfico das áreas: desenho, vértices, pins e importação de KML. */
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
		const resposta = await fetch(`/api/mapeamento/${area.id}`, {
			method: "DELETE",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ confirmar: true, versao: area.versao }),
		});
		if (resposta.ok) location.assign("/mapeamento");
		else avisar("Área não excluída. Confira a versão e a permissão de edição.");
	}
	const [lista, listar] = useState<FichaArea[]>([]),
		[area, editar] = useState<FichaArea | null>(null),
		[aviso, avisar] = useState(""),
		[mapa, mapear] = useState<google.maps.Map | null>(null);
	const [desenhar, desenho] = useState(false),
		[anterior, guardar] = useState<Ponto[][]>([]);
	const [arquivo, mostrarArquivo] = useState(false);
	const enquadrado = useRef("");
	const [pins, mostrarPins] = useState<
		{ id: string; nome: string; ponto: Ponto; centro: boolean; editavel: boolean }[]
	>([]);
	const [modoPin, marcarPin] = useState(false),
		[nomePin, nomearPin] = useState("");
	const balao = useRef<google.maps.InfoWindow | null>(null);
	const salvando = useRef(false);
	async function carregarPins() {
		const resposta = await fetch("/api/mapeamento/pins");
		const lidos = listaPins.safeParse(await resposta.json());
		if (!resposta.ok || !lidos.success) throw new Error("Falha ao carregar pins");
		mostrarPins(lidos.data.dados);
	}
	useEffect(() => {
		async function iniciarPins() {
			try {
				await carregarPins();
			} catch (erro) {
				avisar(String(erro));
			}
		}
		void iniciarPins();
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
		const centro = pins.find((pin) => pin.centro);
		if (centro && !centralizado.current) {
			mapa.setCenter({ lng: centro.ponto[0], lat: centro.ponto[1] });
			mapa.setZoom(15);
			centralizado.current = true;
		}

		const exibidos = [...pins, ...(pinEscolhido && !pinEscolhido.id ? [pinEscolhido] : [])];
		const marcadores = exibidos.map((pin) => {
			const marcador = new google.maps.marker.AdvancedMarkerElement({
				map: mapa,
				title: pin.nome || "Novo pin",
				position: { lng: pin.ponto[0], lat: pin.ponto[1] },
				content: conteudoPin(pin.nome, pin.centro),
				gmpClickable: true,
			});
			marcador.addEventListener("gmp-click", () => {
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
			if (evento.target instanceof Element && evento.target.closest(".gm-style-iw,button,a"))
				return;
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
			for (const marcador of marcadores) marcador.map = null;
		};
	}, [mapa, pins, modoPin, pinEscolhido, desenhar, editando]);
	function resumo(item: FichaArea) {
		if (!mapa) return;
		balao.current?.close();
		const info = new google.maps.InfoWindow({
			disableAutoPan: false,
			headerDisabled: true,
			maxWidth: 280,
		});
		balao.current = info;
		const caixa = conteudoArea(item, () => {
			info.close();
			if (balao.current === info) balao.current = null;
		});
		info.setContent(caixa);
		info.setPosition(pontaNorte(item.pontos));
		info.addListener("closeclick", () => {
			if (balao.current === info) balao.current = null;
		});
		info.open({ map: mapa });
	}
	const painel = useRef<HTMLDivElement>(null);
	async function carregar() {
		const resposta = await fetch("/api/mapeamento", { cache: "no-store" });
		const lidas = listaMapeamento.safeParse(await resposta.json());
		if (!resposta.ok || !lidas.success) throw new Error("Falha ao carregar áreas.");
		const itens = lidas.data.dados;
		listar(itens);
		const params = new URLSearchParams(location.search);
		const escolhido = itens.find((item) => item.id === params.get("area"));
		if (params.get("vinculoPendente"))
			avisar("Imóvel criado. Selecione-o em Imóveis vinculados para concluir o vínculo.");
		if (escolhido) {
			if (escolhido.negociada) mostrarArquivo(true);
			editar(escolhido);
			if (params.get("editar") === "1" && escolhido.editavel)
				location.replace(`/mapeamento/${escolhido.id}/editar`);
		}
	}
	useEffect(() => {
		async function recarregar() {
			try {
				await carregar();
			} catch (erro) {
				avisar(String(erro));
			}
		}
		const atualizar = () => void recarregar();
		atualizar();
		window.addEventListener("areas-importadas", atualizar);
		return () => window.removeEventListener("areas-importadas", atualizar);
	}, []);
	function selecionar(item: FichaArea) {
		editar(item);
		guardar([]);
		escolherPin(null);
		modoEdicao(false);
		desenho(false);
	}
	// Uma nova importação substitui a seleção durante a renderização, sem um efeito em cascata.
	const [entradaVista, verEntrada] = useState<Importada | null>(null);
	if (entrada !== entradaVista) {
		verEntrada(entrada);
		if (entrada) abrirImportada(entrada);
	}
	function abrirImportada(importada: Importada) {
		const iguais = lista.filter(
			(item) => JSON.stringify(item.pontos) === JSON.stringify(importada.pontos),
		);
		const base =
			lista.find((item) => item.id === importada.id) ??
			(iguais.length === 1 ? iguais.at(0) : undefined);
		selecionar({
			...(base ?? nova()),
			...importada,
			ficha: { ...base?.ficha, ...importada.ficha },
			id: base?.id ?? crypto.randomUUID(),
		});
		avisar(
			base ?
				"Compare a proposta com o cadastro antes de salvar."
			:	"Revise a área importada. Para atualizar um cadastro existente, escolha-o abaixo.",
		);
	}
	useEffect(() => {
		if (!painel.current || new URLSearchParams(location.search).get("editar") === "1") return;
		let cancelado = false;
		const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
		if (!key) {
			avisar("Configure a chave de mapas para abrir o editor geográfico.");
			return;
		}
		async function abrirMapa(chave: string) {
			try {
				const mapas = await carregarGoogle(chave);
				const [biblioteca] = await Promise.all([
					mapas.importLibrary("maps"),
					// Os marcadores do editor usam `google.maps.marker` de forma síncrona.
					mapas.importLibrary("marker"),
				]);
				if (!cancelado && painel.current)
					mapear(
						new biblioteca.Map(painel.current, {
							center: { lat: -7.1, lng: -34.85 },
							zoom: 15,
							mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID",
							mapTypeId: "satellite",
							// Google's own is a light grey, a flash in the dark theme.
							backgroundColor: getComputedStyle(painel.current).backgroundColor,
							mapTypeControl: false,
							fullscreenControl: false,
							tilt: 0,
							gestureHandling: "greedy",
							streetViewControl: false,
							cameraControl: false,
						}),
					);
			} catch (erro) {
				avisar(String(erro));
			}
		}
		void abrirMapa(key);
		return () => {
			cancelado = true;
		};
	}, []);
	useEffect(() => {
		if (!mapa) return;
		const objetos: google.maps.Polygon[] = [],
			marcadores: google.maps.marker.AdvancedMarkerElement[] = [];
		const limites = new google.maps.LatLngBounds();
		for (const item of lista) for (const [lng, lat] of item.pontos) limites.extend({ lng, lat });

		for (const item of previas) {
			const paths = item.pontos.map(([lng, lat]) => ({ lng, lat }));
			for (const ponto of paths) limites.extend(ponto);
			if (
				lista.some(
					(salva) =>
						salva.id === item.id || JSON.stringify(salva.pontos) === JSON.stringify(item.pontos),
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
			marcadores.push(
				new google.maps.marker.AdvancedMarkerElement({
					map: mapa,
					position: { lng, lat },
					title: item.nome,
				}),
			);
		}
		const chave = limites.isEmpty() ? "" : limites.toUrlValue();
		if (!centralizado.current && chave && enquadrado.current !== chave) {
			enquadrado.current = chave;
			mapa.fitBounds(limites, 45);
		}
		return () => {
			for (const objeto of objetos) {
				google.maps.event.clearInstanceListeners(objeto);
				objeto.setMap(null);
			}
			for (const marcador of marcadores) marcador.map = null;
		};
	}, [mapa, lista, previas, referencias, desenhar, escolherPrevia]);
	function pontos(novos: Ponto[]) {
		if (!area) return;
		guardar([...anterior.slice(-49), area.pontos]);
		editar({ ...area, pontos: novos });
	}
	useEffect(() => {
		if (!mapa) return;
		const vertices: google.maps.marker.AdvancedMarkerElement[] = [];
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
			for (
				let index = 1;
				index < (desenhar ? path.length : path.length + 1) && path.length >= 2;
				index++
			) {
				const inicio = path.at(index - 1),
					fim = path.at(index % path.length),
					lado = lados.at(index - 1);
				if (!inicio || !fim || lado === undefined) continue;
				const radiano = Math.PI / 180,
					deltaNorte =
						(Math.log(Math.tan(Math.PI / 4 + (fim.lat * radiano) / 2)) -
							Math.log(Math.tan(Math.PI / 4 + (inicio.lat * radiano) / 2))) /
						radiano;
				let angulo = (Math.atan2(-deltaNorte, fim.lng - inicio.lng) * 180) / Math.PI;
				if (angulo > 90) angulo -= 180;
				if (angulo < -90) angulo += 180;
				const fonte = fonteMedida(zoom),
					texto = `${lado.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m`;
				const orientacao = area.pontos.reduce((total, atual, indice) => {
					const proximo = area.pontos.at((indice + 1) % area.pontos.length) ?? atual;
					return total + atual[0] * proximo[1] - proximo[0] * atual[1];
				}, 0);
				const horizontal = fim.lng - inicio.lng,
					comprimento = Math.hypot(horizontal, deltaNorte) || 1;
				const deslocamento = (360 / (256 * 2 ** zoom)) * (fonte + 8);
				const sinal = orientacao >= 0 ? 1 : -1;
				const longitude =
					(inicio.lng + fim.lng) / 2 + ((sinal * deltaNorte) / comprimento) * deslocamento;
				const latitude =
					(inicio.lat + fim.lat) / 2 -
					((sinal * horizontal) / comprimento) *
						deslocamento *
						Math.cos(((inicio.lat + fim.lat) / 2) * radiano);
				vertices.push(
					marcadorCentrado(
						mapa,
						{ lat: latitude, lng: longitude },
						conteudoMedida(iconeMedida(texto, fonte, angulo)),
						{ zIndex: 2 },
					),
				);
			}
		}
		if (desenhar && area)
			for (const [indice, [lng, lat]] of area.pontos.entries()) {
				// Tocar um vértice anterior ao último fecha o desenho e salva a área.
				const fecha = area.pontos.length >= 3 && indice < area.pontos.length - 1;
				const vertice = marcadorCentrado(mapa, { lat, lng }, alcaVertice("white"), {
					gmpClickable: fecha,
				});
				if (fecha) vertice.addEventListener("gmp-click", () => void salvar(true));
				vertices.push(vertice);
			}
		const objetos: google.maps.Polygon[] = [];
		const eventos: google.maps.MapsEventListener[] = [];
		for (const item of [
			...lista.filter((salva) => salva.id !== area?.id && (arquivo || !salva.negociada)),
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
				poly.addListener("click", () => {
					selecionar(item);
					resumo(item);
				}),
			);
			if (ativo && editando) {
				for (const [index, [lng, lat]] of item.pontos.entries()) {
					const vertice = marcadorCentrado(mapa, { lat, lng }, alcaVertice(item.cor), {
						gmpDraggable: true,
					});
					vertices.push(vertice);
					vertice.addEventListener("gmp-dragend", () => {
						const { position } = vertice;
						if (!position) return;
						const solto = new google.maps.LatLng(position);
						pontos(
							item.pontos.map((ponto, outro) =>
								outro === index ? [solto.lng(), solto.lat()] : ponto,
							),
						);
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
			for (const vertice of vertices) vertice.map = null;
			for (const evento of eventos) evento.remove();
			for (const objeto of objetos) objeto.setMap(null);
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
			const resposta = await fetch("/api/mapeamento", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(dados),
			});
			if (!resposta.ok)
				throw new Error(await erroMapeamento(resposta, "Não foi possível salvar a área."));
			const gravada = areaGravada.parse(await resposta.json());
			selecionar({ ...dados, versao: gravada.versao });
			await carregar();
			avisar("Área salva.");
		} catch (erro) {
			avisar(String(erro));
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
				`/api/mapeamento/pins${pinEscolhido.id ? `/${pinEscolhido.id}` : ""}`,
				{
					method: pinEscolhido.id ? "PUT" : "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ nome: nomePin.trim(), ponto: pinEscolhido.ponto }),
				},
			);
			if (!resposta.ok) throw new Error("Não foi possível salvar o pin.");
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
			const resposta = await fetch(`/api/mapeamento/pins/${pinEscolhido.id}`, {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ confirmar: true }),
			});
			if (!resposta.ok) throw new Error("Não foi possível excluir o pin.");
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
				<div
					ref={painel}
					className="crm-mapping-canvas"
					role="region"
					aria-label="Mapa das áreas"
				/>
				{mapa && <VistaRua mapa={mapa} ferramenta={ferramentaRua} />}
				{arquivo && mapa && <PontosArquivo mapa={mapa} />}
			</div>
			<div className="crm-mapa-seletor">
				<SeletorBusca
					label="Selecione a área"
					valor={pinEscolhido?.id ?? area?.id ?? pins.at(0)?.id ?? ""}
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
					key={area ? `${area.id}:${area.versao}` : "vazio"}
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
