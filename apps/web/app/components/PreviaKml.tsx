"use client";

import { useMemo, useRef, useState } from "react";

import { atributosKml } from "@/lib/estilo-kml";

import EditorAreas from "./EditorAreas";

import type { Importada } from "./EditorAreas";

type Registro = {
	nome: string;
	entrada?: Importada;
	ponto?: [number, number];
	desenho?: string;
	medidas?: string;
	situacao: string;
};
function conferir(texto: string): Registro[] {
	if (/<!DOCTYPE/i.test(texto)) throw Error("Documento XML não aceito.");
	const xml = new DOMParser().parseFromString(texto, "application/xml");
	if (xml.querySelector("parsererror") || xml.documentElement.localName !== "kml")
		throw Error("Arquivo KML inválido.");
	return Array.from(xml.getElementsByTagNameNS("*", "Placemark"), (marca, indice) => {
		const nome =
			marca.getElementsByTagNameNS("*", "name")[0]?.textContent?.trim() || "Local " + (indice + 1);
		const poligonos = marca.getElementsByTagNameNS("*", "Polygon");
		if (!poligonos.length && marca.getElementsByTagNameNS("*", "Point").length) {
			const valor = marca
				.getElementsByTagNameNS("*", "Point")[0]
				?.getElementsByTagNameNS("*", "coordinates")[0]
				?.textContent?.trim();
			const par = valor?.split(",").slice(0, 2).map(Number);
			if (
				!par ||
				par.length !== 2 ||
				!par.every(Number.isFinite) ||
				Math.abs(par[0]!) > 180 ||
				Math.abs(par[1]!) > 90
			)
				return { nome, situacao: "Revisar coordenadas" };
			return { nome, ponto: par as [number, number], situacao: "Ponto de referência" };
		}
		const aneis = marca.getElementsByTagNameNS("*", "LinearRing");
		if (poligonos.length !== 1 || aneis.length !== 1)
			return { nome, situacao: "Revisar geometria" };
		const textoCoordenadas =
			aneis[0]?.getElementsByTagNameNS("*", "coordinates")[0]?.textContent || "";
		const pontos = textoCoordenadas
			.trim()
			.split(/\s+/)
			.map((par) =>
				par
					.split(",")
					.slice(0, 2)
					.map((valor) => (valor.trim() ? Number(valor) : NaN)),
			);
		if (
			pontos.length < 4 ||
			pontos.some(
				([lon, lat]) =>
					!Number.isFinite(lon) ||
					!Number.isFinite(lat) ||
					Math.abs(lon!) > 180 ||
					Math.abs(lat!) > 90,
			) ||
			String(pontos[0]) !== String(pontos.at(-1))
		)
			return { nome, situacao: "Revisar coordenadas" };
		const limites = pontos.reduce(
			([minX, minY, maxX, maxY], [lon, lat]) => [
				Math.min(minX!, lon!),
				Math.min(minY!, lat!),
				Math.max(maxX!, lon!),
				Math.max(maxY!, lat!),
			],
			[Infinity, Infinity, -Infinity, -Infinity],
		);
		const [minX, minY, maxX, maxY] = limites as [number, number, number, number];
		const escala = Math.max(maxX - minX, maxY - minY);
		if (!escala) return { nome, situacao: "Revisar contorno" };
		const desenho = pontos
			.map(([lon, lat]) =>
				[5 + (90 * (lon! - minX)) / escala, 5 + (90 * (maxY - lat!)) / escala].join(","),
			)
			.join(" ");
		const rad = Math.PI / 180;
		const metro = 6371008.8 * rad;
		const horizontal = metro * Math.cos(((minY + maxY) * rad) / 2);
		let dobroArea = 0,
			perimetro = 0;
		for (let indice = 1; indice < pontos.length; indice++) {
			const anterior = pontos[indice - 1]!,
				atual = pontos[indice]!;
			const ax = (anterior[0]! - minX) * horizontal,
				ay = (anterior[1]! - minY) * metro;
			const bx = (atual[0]! - minX) * horizontal,
				by = (atual[1]! - minY) * metro;
			dobroArea += ax * by - bx * ay;
			perimetro += Math.hypot(bx - ax, by - ay);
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
			medidas:
				formato.format(Math.abs(dobroArea) / 2) +
				" m² · Perímetro " +
				formato.format(perimetro) +
				" m (aproximados)",
		};
	});
}
export default function PreviaKml() {
	const [registros, mostrar] = useState<Registro[]>([]);
	const [aviso, avisar] = useState("");
	const [entrada, importar] = useState<Importada | null>(null);
	const leitura = useRef(0);
	const documento = useRef("");
	const [selecionado, selecionar] = useState<number | null>(null);
	const [nome, renomear] = useState("");
	const [vertices, alterarVertices] = useState("");
	const [passado, guardarPassado] = useState<string[]>([]);
	const [futuro, guardarFuturo] = useState<string[]>([]);
	function elementos(xml: Document) {
		return xml.getElementsByTagNameNS("*", "Placemark");
	}
	function escolher(indice: number) {
		const marca = elementos(new DOMParser().parseFromString(documento.current, "application/xml"))[
			indice
		];
		if (!marca) return;
		selecionar(indice);
		renomear(registros[indice]!.nome);
		alterarVertices(
			marca
				.getElementsByTagNameNS("*", "coordinates")[0]
				?.textContent?.trim()
				.split(/\s+/)
				.join("\n") ?? "",
		);
	}
	function exibir(texto: string) {
		documento.current = texto;
		mostrar(conferir(texto));
		selecionar(null);
	}
	function aplicar() {
		if (selecionado === null) return;
		const xml = new DOMParser().parseFromString(documento.current, "application/xml");
		const marca = elementos(xml)[selecionado]!;
		let titulo = Array.from(marca.children).find((elemento) => elemento.localName === "name");
		if (!titulo) {
			titulo = xml.createElementNS(marca.namespaceURI, "name");
			marca.prepend(titulo);
		}
		if (!nome.trim()) {
			avisar("Informe o nome do local.");
			return;
		}
		titulo.textContent = nome.trim();
		if (registros[selecionado]?.desenho) {
			const coordenadas = marca.getElementsByTagNameNS("*", "coordinates")[0]!;
			coordenadas.textContent = vertices.trim();
		}
		const novo = new XMLSerializer().serializeToString(xml);
		if (registros[selecionado]?.desenho && !conferir(novo)[selecionado]?.desenho) {
			avisar("Revise os vértices e feche o contorno repetindo o primeiro ponto.");
			return;
		}
		if (novo !== documento.current) {
			guardarPassado([...passado.slice(-9), documento.current]);
			guardarFuturo([]);
			exibir(novo);
		}
		selecionar(null);
		avisar("Alteração aplicada à prévia. Exporte o KML para guardar.");
	}
	function exportar() {
		const url = URL.createObjectURL(
			new Blob([documento.current], { type: "application/vnd.google-earth.kml+xml" }),
		);
		const link = document.createElement("a");
		link.href = url;
		link.download = "mapeamento.kml";
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
	async function abrir(arquivo?: File) {
		const vez = ++leitura.current;
		mostrar([]);
		documento.current = "";
		selecionar(null);
		guardarPassado([]);
		guardarFuturo([]);
		avisar("");
		if (!arquivo) return;
		try {
			if (arquivo.size > 5_000_000) throw Error("Escolha um KML de até 5 MB.");
			const texto = await arquivo.text();
			const itens = conferir(texto);
			if (vez === leitura.current) {
				documento.current = texto;
				mostrar(itens);
				avisar(itens.length + " locais encontrados.");
			}
		} catch (erro) {
			if (vez === leitura.current)
				avisar(erro instanceof Error ? erro.message : "Falha ao ler arquivo.");
		}
	}
	const previas = useMemo(
		() => registros.flatMap((x) => (x.entrada ? [x.entrada] : [])),
		[registros],
	);
	const referencias = useMemo(
		() => registros.flatMap((x) => (x.ponto ? [{ nome: x.nome, ponto: x.ponto }] : [])),
		[registros],
	);
	return (
		<section>
			<EditorAreas
				entrada={entrada}
				previas={previas}
				referencias={referencias}
				escolherPrevia={importar}
			/>
			<section id="importar-kml" className="crm-mapping-card">
				<h2>Importar KML</h2>
				<p>
					Selecione o KML para ver os terrenos no mapa. Escolha uma área para conferir e salvar no
					CRM.
				</p>
				<label>
					Arquivo KML{" "}
					<input
						type="file"
						accept=".kml"
						onChange={(evento) => void abrir(evento.target.files?.[0])}
					/>
				</label>
				<p role="status">{aviso}</p>
				{registros.length > 0 && (
					<div className="flex flex-wrap gap-3">
						<button type="button" disabled={selecionado !== null} onClick={exportar}>
							Exportar KML
						</button>
						<button
							type="button"
							disabled={!passado.length}
							onClick={() => {
								guardarFuturo([...futuro, documento.current]);
								exibir(passado[passado.length - 1]!);
								guardarPassado(passado.slice(0, -1));
							}}
						>
							Desfazer
						</button>
						<button
							type="button"
							disabled={!futuro.length}
							onClick={() => {
								guardarPassado([...passado, documento.current]);
								exibir(futuro[futuro.length - 1]!);
								guardarFuturo(futuro.slice(0, -1));
							}}
						>
							Refazer
						</button>
					</div>
				)}
				<ul className="grid gap-3 sm:grid-cols-2">
					{registros.map((item, indice) => (
						<li className="rounded border p-3" key={indice}>
							<strong>{item.nome}</strong>
							<p>{item.situacao}</p>
							<p>{item.medidas}</p>
							{item.entrada && (
								<button onClick={() => importar({ ...item.entrada! })}>
									Conferir e cadastrar área
								</button>
							)}
							{selecionado === indice ?
								<fieldset className="grid gap-2">
									<legend>Editar local</legend>
									<label>
										Nome <input value={nome} onChange={(evento) => renomear(evento.target.value)} />
									</label>
									{item.desenho && (
										<label>
											Vértices (longitude,latitude por linha)
											<textarea
												rows={6}
												value={vertices}
												onChange={(evento) => alterarVertices(evento.target.value)}
											/>
										</label>
									)}
									<button type="button" onClick={aplicar}>
										Aplicar
									</button>
									<button type="button" onClick={() => selecionar(null)}>
										Cancelar
									</button>
								</fieldset>
							:	<button
									type="button"
									disabled={selecionado !== null}
									onClick={() => escolher(indice)}
								>
									Editar local
								</button>
							}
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
					))}
				</ul>
			</section>
		</section>
	);
}
