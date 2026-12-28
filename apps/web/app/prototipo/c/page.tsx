import Image from "next/image";
import Link from "next/link";

import { buscar, foto, imoveis, medidas, preco, titulo, whatsapp } from "../dados";

import estilo from "./c.module.css";
import Chave from "./Chave";

import type { Busca } from "../dados";

/** Escolhidos pela gestão para o quadro ("Destacar no site"). */
const NO_QUADRO = ["57", "42", "94", "76", "99", "81"];

const NEGOCIOS = [
	["", "Todos"],
	["comprar", "Para comprar"],
	["alugar", "Para alugar"],
];

/** Início da versão C: a história, o quadro de chaves e o livro com todos os imóveis. */
export default async function Inicio({ searchParams }: { searchParams: Promise<Busca> }) {
	const busca = await searchParams;
	const negocio = typeof busca.negocio === "string" ? busca.negocio : "";
	const escolhidos = NO_QUADRO.flatMap((cod) => imoveis.filter((imovel) => imovel.cod === cod));
	return (
		<main>
			<section className={estilo.quadro}>
				<div className={estilo.abertura}>
					<h1>Desde 1977, a chave passa por aqui.</h1>
					<div>
						<p>
							A Garcia vende, aluga e administra imóveis em João Pessoa há quase cinquenta anos.
							Estas são algumas das chaves disponíveis agora.
						</p>
						<Link href="#livro">Ver todos os imóveis</Link>
					</div>
				</div>
				<ul className={estilo.ganchos}>
					{escolhidos.map((imovel) => (
						<li key={imovel.cod}>
							<Chave imovel={imovel} />
						</li>
					))}
				</ul>
			</section>
			<section className={estilo.livro} id="livro">
				<div className={estilo.cabeca}>
					<h2>O livro de imóveis</h2>
					<nav aria-label="Comprar ou alugar">
						{NEGOCIOS.map(([valor, rotulo]) => (
							<Link
								key={valor}
								href={`/prototipo/c?negocio=${valor}#livro`}
								scroll={false}
								aria-current={valor === negocio}
							>
								{rotulo}
							</Link>
						))}
					</nav>
				</div>
				<ul>
					{buscar({ negocio }).map((imovel) => (
						<li key={imovel.cod}>
							<Link href={`/prototipo/c/imovel/${imovel.cod}`}>
								<Image src={foto(imovel.fotos[0])} alt="" width={240} height={180} sizes="160px" />
								<span className={estilo.linha}>
									<b>{titulo(imovel)}</b>
									<span>{medidas(imovel).join(", ")}</span>
								</span>
								<strong>{preco(imovel)}</strong>
							</Link>
						</li>
					))}
				</ul>
			</section>
			<section className={estilo.proprietarios} id="proprietarios">
				<h2>Tem um imóvel? Deixe a chave com a gente.</h2>
				<div>
					<p>
						Diga onde ele fica e se é para vender ou alugar. A equipe conversa com você sobre preço,
						anúncio e administração.
					</p>
					<a className={estilo.zap} href={whatsapp("Olá! Quero anunciar meu imóvel com a Garcia.")}>
						Anunciar meu imóvel
					</a>
				</div>
			</section>
		</main>
	);
}
