import Image from "next/image";
import Link from "next/link";

import { buscar, foto, imoveis, titulo, whatsapp } from "../dados";

import estilo from "./b.module.css";
import Cartao from "./Cartao";
import { linhaDaCosta, PARA_DENTRO, PRAIAS } from "./lugares";

import type { Busca } from "../dados";

const NEGOCIOS = [
	["", "Comprar ou alugar"],
	["comprar", "Só comprar"],
	["alugar", "Só alugar"],
];

/** Início da versão B: a costa de norte a sul; tocar num lugar mostra o que há nele. */
export default async function Inicio({ searchParams }: { searchParams: Promise<Busca> }) {
	const busca = await searchParams;
	const bairro = typeof busca.bairro === "string" ? busca.bairro : "";
	const negocio = typeof busca.negocio === "string" ? busca.negocio : "";
	const achados = buscar({ bairro, negocio, max: busca.max, ordem: busca.ordem });
	const vista = (bairro && achados[0]) || imoveis[0];
	const quantos = (nome: string) => buscar({ bairro: nome, negocio }).length;
	const destino = (lugar: string, tipo = negocio) =>
		`/prototipo/b?${new URLSearchParams({ ...(lugar && { bairro: lugar }), ...(tipo && { negocio: tipo }) }).toString()}#imoveis`;
	return (
		<main>
			<section className={estilo.orla}>
				<div className={estilo.mar}>
					<Image src={foto(vista.fotos[0])} alt={titulo(vista)} fill sizes="70vw" preload />
				</div>
				<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
					<path className={estilo.raso} d={`${linhaDaCosta()} L -10 1020 L -10 -20 Z`} />
					<path className={estilo.areia} d={`${linhaDaCosta()} L -10 1020 L -10 -20 Z`} />
					<path className={estilo.chao} d={`${linhaDaCosta()} L -10 1020 L -10 -20 Z`} />
				</svg>
				<h1>Em que praia você quer acordar?</h1>
				<ol className={estilo.praias} aria-label="Bairros da orla, de norte a sul">
					{PRAIAS.map(({ nome, alt, costa }) => (
						<li
							key={nome}
							style={
								{
									"--alt": `${String(alt / 10)}%`,
									"--costa": `${String(costa / 10)}%`,
								} as React.CSSProperties
							}
						>
							<Link href={destino(nome)} scroll={false} aria-current={nome === bairro}>
								{nome} <span>{quantos(nome) || "nenhum"}</span>
							</Link>
						</li>
					))}
				</ol>
			</section>
			<div className={estilo.dentro}>
				<p>
					Mais para dentro:{" "}
					{PARA_DENTRO.map((nome) => (
						<Link key={nome} href={destino(nome)} scroll={false} aria-current={nome === bairro}>
							{nome} <span>{quantos(nome)}</span>
						</Link>
					))}
				</p>
			</div>
			<section className={estilo.lista} id="imoveis">
				<div className={estilo.cabeca}>
					<h2>{bairro ? `Imóveis em ${bairro}` : "Todos os imóveis, de norte a sul"}</h2>
					<nav aria-label="Comprar ou alugar">
						{NEGOCIOS.map(([valor, rotulo]) => (
							<Link
								key={valor}
								href={destino(bairro, valor)}
								scroll={false}
								aria-current={valor === negocio}
							>
								{rotulo}
							</Link>
						))}
						{bairro && <Link href={destino("")}>Ver a orla toda</Link>}
					</nav>
				</div>
				<div className={estilo.grade}>
					{achados.map((imovel) => (
						<Cartao key={imovel.cod} imovel={imovel} />
					))}
				</div>
				{!achados.length && (
					<p className={estilo.vazio}>
						Agora não temos imóvel aqui.{" "}
						<a
							href={whatsapp(`Olá! Procuro um imóvel em ${bairro}. Podem me avisar quando surgir?`)}
						>
							Peça para avisarmos quando surgir
						</a>
						.
					</p>
				)}
			</section>
			<section className={estilo.anuncie}>
				<h2>Seu imóvel fica por aqui?</h2>
				<p>Diga o bairro e se quer vender ou alugar. A equipe responde pelo WhatsApp.</p>
				<a className={estilo.zap} href={whatsapp("Olá! Quero anunciar meu imóvel com a Garcia.")}>
					Anunciar meu imóvel
				</a>
			</section>
		</main>
	);
}
