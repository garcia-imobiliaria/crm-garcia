"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { mesmoTerreno } from "@/lib/comparar-contorno";
import { atributosKml } from "@/lib/estilo-kml";
import { exportarAreas } from "@/lib/kml-area";
import { areaGravada, listaMapeamento } from "@/lib/mapeamento-client";

import EditorAreas from "./EditorAreas";

import type { FichaArea } from "@crm/shared";

import type { Importada } from "./EditorAreas";

interface Registro {
	nome: string;
	entrada?: Importada;
	ponto?: [number, number];
	desenho?: string;
	medidas?: string;
	situacao: string;
}

/**
 * Lê os locais de um KML: áreas com contorno e medidas, pontos de referência e o que precisa de revisão.
 *
 * @param texto - Conteúdo do arquivo.
 *
 * @returns Um registro por marcação do arquivo.
 */
function conferir(texto: string): Registro[] {
	if (/<!DOCTYPE/i.test(texto)) throw new Error("Documento XML não aceito.");
	const xml = new DOMParser().parseFromString(texto, "application/xml");
	if (xml.querySelector("parsererror") || xml.documentElement.localName !== "kml")
		throw new Error("Arquivo KML inválido.");
	return Array.from(xml.getElementsByTagNameNS("*", "Placemark"), (marca, indice) => {
		const nome =
			marca.getElementsByTagNameNS("*", "name").item(0)?.textContent.trim() ||
			`Local ${indice + 1}`;
		const poligonos = marca.getElementsByTagNameNS("*", "Polygon");
		if (!poligonos.length && marca.getElementsByTagNameNS("*", "Point").length) {
			const valor = marca
				.getElementsByTagNameNS("*", "Point")
				.item(0)
				?.getElementsByTagNameNS("*", "coordinates")
				.item(0)
				?.textContent.trim();
			const par = valor?.split(",").slice(0, 2).map(Number) ?? [];
			const longitude = par.at(0),
				latitude = par.at(1);
			if (
				longitude === undefined ||
				latitude === undefined ||
				!Number.isFinite(longitude) ||
				!Number.isFinite(latitude) ||
				Math.abs(longitude) > 180 ||
				Math.abs(latitude) > 90
			)
				return { nome, situacao: "Revisar coordenadas" };
			return { nome, ponto: [longitude, latitude], situacao: "Ponto de referência" };
		}
		const aneis = marca.getElementsByTagNameNS("*", "LinearRing");
		if (poligonos.length !== 1 || aneis.length !== 1)
			return { nome, situacao: "Revisar geometria" };
		const textoCoordenadas =
			aneis.item(0)?.getElementsByTagNameNS("*", "coordinates").item(0)?.textContent ?? "";
		const pontos = textoCoordenadas
			.trim()
			.split(/\s+/)
			.map((par) =>
				par
					.split(",")
					.slice(0, 2)
					.map((valor) => (valor.trim() ? Number(valor) : Number.NaN)),
			);
		if (
			pontos.length < 4 ||
			pontos.some(
				([lon, lat]) =>
					!Number.isFinite(lon) ||
					!Number.isFinite(lat) ||
					Math.abs(lon) > 180 ||
					Math.abs(lat) > 90,
			) ||
			String(pontos[0]) !== String(pontos.at(-1))
		)
			return { nome, situacao: "Revisar coordenadas" };
		const limites = pontos.reduce(
			([minX, minY, maxX, maxY], [lon, lat]) => [
				Math.min(minX, lon),
				Math.min(minY, lat),
				Math.max(maxX, lon),
				Math.max(maxY, lat),
			],
			[Infinity, Infinity, -Infinity, -Infinity],
		);
		const [minX, minY, maxX, maxY] = limites as [number, number, number, number];
		const escala = Math.max(maxX - minX, maxY - minY);
		if (!escala) return { nome, situacao: "Revisar contorno" };
		const desenho = pontos
			.map(([lon, lat]) =>
				[5 + (90 * (lon - minX)) / escala, 5 + (90 * (maxY - lat)) / escala].join(","),
			)
			.join(" ");
		const rad = Math.PI / 180;
		const metro = 6371008.8 * rad;
		const horizontal = metro * Math.cos(((minY + maxY) * rad) / 2);
		let dobroArea = 0,
			perimetro = 0;
		for (let indice = 1; indice < pontos.length; indice++) {
			const anterior = pontos[indice - 1],
				atual = pontos[indice];
			const lesteAnterior = (anterior[0] - minX) * horizontal,
				norteAnterior = (anterior[1] - minY) * metro;
			const lesteAtual = (atual[0] - minX) * horizontal,
				norteAtual = (atual[1] - minY) * metro;
			dobroArea += lesteAnterior * norteAtual - lesteAtual * norteAnterior;
			perimetro += Math.hypot(lesteAtual - lesteAnterior, norteAtual - norteAnterior);
		}
		const formato = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
		return {
			nome,
			desenho,
			situacao: "Área",
			entrada: {
				...atributosKml(marca),
				nome,
				pontos: pontos.slice(0, -1) as [number, number][],
				id: marca.getAttribute("id")?.replace(/^crm-/, ""),
			},
			medidas: `${formato.format(Math.abs(dobroArea) / 2)} m² · Perímetro ${formato.format(
				perimetro,
			)} m (aproximados)`,
		};
	});
}

/** Mapa de áreas com a importação e a exportação de KML. */
export default function PreviaKml({ config }: { config: boolean }) {
	const [areas, setAreas] = useState<FichaArea[]>([]),
		[pronto, setPronto] = useState(false);
	const [lendo, ocupado] = useState(false);
	const [registros, mostrar] = useState<Registro[]>([]);
	const [aviso, avisar] = useState("");
	async function carregarAreas() {
		const resposta = await fetch("/api/mapeamento", { cache: "no-store" });
		const lidas = listaMapeamento.safeParse(await resposta.json());
		if (!resposta.ok || !lidas.success) throw new Error("Falha ao consultar áreas existentes.");
		setAreas(lidas.data.dados);
		setPronto(true);
		return lidas.data.dados;
	}
	useEffect(() => {
		async function iniciar() {
			try {
				await carregarAreas();
			} catch (erro) {
				avisar(String(erro));
			}
		}
		void iniciar();
	}, []);
	const [entrada, importar] = useState<Importada | null>(null);
	const leitura = useRef(0);
	const documento = useRef("");

	async function abrir(arquivo?: File) {
		const vez = ++leitura.current;
		mostrar([]);
		documento.current = "";

		avisar("");
		if (!arquivo) return;
		try {
			if (arquivo.size > 5_000_000) throw new Error("Escolha um KML de até 5 MB.");
			ocupado(true);
			const existentes = await carregarAreas();
			if (
				existentes.length &&
				!confirm(
					"Reimportar o KML? Confira as correspondências para evitar associar dados ao terreno errado. Os vínculos existentes serão mantidos.",
				)
			)
				return;
			const texto = await arquivo.text(),
				itens = conferir(texto);
			let novas = 0,
				alteradas = 0,
				iguais = 0;
			for (const item of itens) {
				const imp = item.entrada;
				if (!imp) continue;
				const exato = existentes.find((existente) => existente.id === imp.id);
				const candidatas =
					exato ?
						[exato]
					:	existentes.filter((existente) => mesmoTerreno(existente.pontos, imp.pontos));
				if (candidatas.length > 1) {
					item.situacao = "Revisar correspondência";
					continue;
				}
				const base = candidatas.at(0);
				if (base && !base.editavel) {
					item.situacao = "Sem permissão para atualizar";
					continue;
				}
				const novo = {
					...(base ?? { pasta: "", cor: "#ff0000", opacidade: 100, compartilhada: false }),
					...imp,
					ficha: { ...base?.ficha, ...imp.ficha },
					id: base?.id ?? crypto.randomUUID(),
					versao: base?.versao ?? 0,
				};
				const resposta = await fetch("/api/mapeamento", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(novo),
				});
				const gravada = areaGravada.safeParse(await resposta.json());
				if (!resposta.ok || !gravada.success) {
					item.situacao = "Revisão necessária";
					continue;
				}
				const { versao } = gravada.data;
				if (!base) novas++;
				else if (base.versao === versao) iguais++;
				else alteradas++;
				item.situacao =
					base ?
						base.versao === versao ?
							"Mantida"
						:	"Atualizada"
					:	"Importada";
				item.entrada = { ...imp, id: novo.id };
				const registro = { ...novo, versao, editavel: true };
				if (base) existentes.splice(existentes.indexOf(base), 1, registro);
				else existentes.push(registro);
			}
			await carregarAreas();
			window.dispatchEvent(new Event("areas-importadas"));
			if (vez === leitura.current) {
				documento.current = texto;
				mostrar(itens);
				avisar(
					`${itens.length} locais encontrados. ${novas} novos, ${alteradas} atualizados e ${
						iguais
					} mantidos.`,
				);
			}
		} catch (erro) {
			if (vez === leitura.current)
				avisar(erro instanceof Error ? erro.message : "Falha ao ler arquivo.");
		} finally {
			ocupado(false);
		}
	}
	const previas = useMemo(
		() => registros.flatMap((registro) => (registro.entrada ? [registro.entrada] : [])),
		[registros],
	);
	const referencias = useMemo(
		() =>
			registros.flatMap((registro) =>
				registro.ponto ? [{ nome: registro.nome, ponto: registro.ponto }] : [],
			),
		[registros],
	);
	return (
		<section>
			{!config && (
				<EditorAreas
					entrada={entrada}
					previas={previas}
					referencias={referencias}
					escolherPrevia={importar}
				/>
			)}
			<nav>
				<a href="/mapeamento">Mapa</a> ·{" "}
				<a href="/mapeamento?config=dados">Configurações · Inserção de dados</a>
			</nav>
			{(config || (pronto && !areas.length) || registros.length > 0) && (
				<section id="importar-kml" className="crm-mapping-card">
					<h2>Inserção de dados</h2>
					<button disabled={!areas.length} onClick={() => exportarAreas(areas)}>
						Exportar KML
					</button>
					<p>
						Selecione um KML para importar as áreas e atualizar os contornos já cadastrados no CRM.
					</p>
					<label>
						Arquivo KML{" "}
						<input
							disabled={lendo}
							type="file"
							accept=".kml"
							onChange={(evento) => void abrir(evento.target.files?.[0])}
						/>
					</label>
					<p role="status">{aviso}</p>
					<ul className="grid gap-3 sm:grid-cols-2">
						{registros.map((item, indice) => {
							const importada = item.entrada;
							return (
								<li className="rounded border p-3" key={indice}>
									<strong>{item.nome}</strong>
									<p>{item.situacao}</p>
									<p>{item.medidas}</p>
									{item.entrada?.id && areas.some((area) => area.id === item.entrada?.id) && (
										<a href={`/mapeamento?area=${item.entrada.id}&editar=1`}>Abrir ficha</a>
									)}
									{item.situacao === "Revisar correspondência" && importada && (
										<label>
											Comparar com área existente
											<select
												defaultValue=""
												onChange={async (evento) => {
													const alvo = areas.find((area) => area.id === evento.target.value);
													if (
														!alvo ||
														!confirm("Atualizar o contorno deste cadastro mantendo seus vínculos?")
													)
														return;
													const imp = importada;
													const resposta = await fetch("/api/mapeamento", {
														method: "POST",
														headers: { "Content-Type": "application/json" },
														body: JSON.stringify({
															...alvo,
															...imp,
															id: alvo.id,
															versao: alvo.versao,
															ficha: { ...alvo.ficha, ...imp.ficha },
														}),
													});
													if (!resposta.ok) {
														avisar("Não foi possível confirmar a atualização.");
														return;
													}
													item.entrada = { ...imp, id: alvo.id };
													item.situacao = "Atualizada";
													mostrar([...registros]);
													await carregarAreas();
												}}
											>
												<option value="">Selecione a correspondência</option>
												{areas
													.filter(
														(area) => area.editavel && mesmoTerreno(area.pontos, importada.pontos),
													)
													.map((area) => (
														<option key={area.id} value={area.id}>
															{area.nome}
														</option>
													))}
											</select>
										</label>
									)}
									{item.desenho && (
										<svg
											aria-label={item.nome}
											role="img"
											width="140"
											height="120"
											viewBox="0 0 100 100"
										>
											<polygon
												points={item.desenho}
												fill={item.entrada?.cor ?? "#ff0000"}
												fillOpacity={(item.entrada?.opacidade ?? 100) / 100}
												stroke={item.entrada?.ficha?.linha ?? item.entrada?.cor ?? "#ff0000"}
											/>
										</svg>
									)}
								</li>
							);
						})}
					</ul>
				</section>
			)}
		</section>
	);
}
