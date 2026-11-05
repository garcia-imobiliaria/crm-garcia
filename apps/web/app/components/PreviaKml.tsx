"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { fichaArea } from "@crm/shared";

import { mesmoTerreno } from "@/lib/comparar-contorno";
import { atributosKml } from "@/lib/estilo-kml";
import { exportarAreas } from "@/lib/kml-area";

import EditorAreas from "./EditorAreas";

import type { FichaArea } from "@crm/shared";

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
export default function PreviaKml({ config }: { config: boolean }) {
	const [areas, setAreas] = useState<FichaArea[]>([]),
		[pronto, setPronto] = useState(false);

	const [lendo, ocupado] = useState(false);
	const carregarAreas = async () => {
		const r = await fetch("/api/mapeamento", { cache: "no-store" });
		if (!r.ok) throw Error("Falha ao consultar áreas existentes.");
		const lista = fichaArea.array().parse((await r.json()).dados);
		setAreas(lista);
		setPronto(true);
		return lista;
	};
	useEffect(() => {
		void carregarAreas().catch((e) => avisar(String(e)));
	}, []);
	const [registros, mostrar] = useState<Registro[]>([]);
	const [aviso, avisar] = useState("");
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
			if (arquivo.size > 5_000_000) throw Error("Escolha um KML de até 5 MB.");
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
				const exato = existentes.find((a) => a.id === imp.id);
				const candidatas =
					exato ? [exato] : existentes.filter((a) => mesmoTerreno(a.pontos, imp.pontos));
				if (candidatas.length > 1) {
					item.situacao = "Revisar correspondência";
					continue;
				}
				const base = candidatas[0];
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
				const r = await fetch("/api/mapeamento", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(novo),
				});
				if (!r.ok) {
					item.situacao = "Revisão necessária";
					continue;
				}
				const versao = (await r.json()).versao;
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
					itens.length +
						" locais encontrados. " +
						novas +
						" novos, " +
						alteradas +
						" atualizados e " +
						iguais +
						" mantidos.",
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
		() => registros.flatMap((x) => (x.entrada ? [x.entrada] : [])),
		[registros],
	);
	const referencias = useMemo(
		() => registros.flatMap((x) => (x.ponto ? [{ nome: x.nome, ponto: x.ponto }] : [])),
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
						{registros.map((item, indice) => (
							<li className="rounded border p-3" key={indice}>
								<strong>{item.nome}</strong>
								<p>{item.situacao}</p>
								<p>{item.medidas}</p>
								{item.entrada?.id && areas.some((x) => x.id === item.entrada?.id) && (
									<a href={"/mapeamento?area=" + item.entrada.id + "&editar=1"}>Abrir ficha</a>
								)}
								{item.situacao === "Revisar correspondência" && item.entrada && (
									<label>
										Comparar com área existente
										<select
											defaultValue=""
											onChange={async (e) => {
												const alvo = areas.find((x) => x.id === e.target.value);
												if (
													!alvo ||
													!confirm("Atualizar o contorno deste cadastro mantendo seus vínculos?")
												)
													return;
												const imp = item.entrada!;
												const r = await fetch("/api/mapeamento", {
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
												if (!r.ok) {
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
												.filter((x) => x.editavel && mesmoTerreno(x.pontos, item.entrada!.pontos))
												.map((x) => (
													<option key={x.id} value={x.id}>
														{x.nome}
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
						))}
					</ul>
				</section>
			)}
		</section>
	);
}
