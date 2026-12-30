import Link from "next/link";

import { bairros, buscar, tipos, whatsapp } from "../dados";

import estilo from "./a.module.css";
import Cartao from "./Cartao";

import type { Busca } from "../dados";

const FAIXAS = {
	comprar: [400000, 700000, 1000000, 2000000],
	alugar: [3300, 3500, 5000],
};

/** Início da versão A: as duas placas, os filtros e os imóveis na mesma tela. */
export default async function Inicio({ searchParams }: { searchParams: Promise<Busca> }) {
	const busca = await searchParams;
	const negocio = busca.negocio === "alugar" ? "alugar" : "comprar";
	const achados = buscar({ ...busca, negocio });
	const campo = (nome: string) => (typeof busca[nome] === "string" ? busca[nome] : "");
	return (
		<main>
			<section className={estilo.muroTopo}>
				<h1>Garcia tem. Escolha a placa.</h1>
				<div className={estilo.placas}>
					<Link href="/prototipo/a?negocio=comprar" aria-current={negocio === "comprar"}>
						<b>Comprar</b>
					</Link>
					<Link href="/prototipo/a?negocio=alugar" aria-current={negocio === "alugar"}>
						<b>Alugar</b>
					</Link>
				</div>
				<form className={estilo.filtros} key={JSON.stringify(busca)}>
					<input type="hidden" name="negocio" value={negocio} />
					<label>
						Bairro
						<select name="bairro" defaultValue={campo("bairro")}>
							<option value="">Todos</option>
							{bairros.map((bairro) => (
								<option key={bairro}>{bairro}</option>
							))}
						</select>
					</label>
					<label>
						Tipo
						<select name="tipo" defaultValue={campo("tipo")}>
							<option value="">Todos</option>
							{tipos.map((tipo) => (
								<option key={tipo}>{tipo}</option>
							))}
						</select>
					</label>
					<label>
						Preço até
						<select name="max" defaultValue={campo("max")}>
							<option value="">Sem limite</option>
							{FAIXAS[negocio].map((valor) => (
								<option key={valor} value={valor}>
									R$ {valor.toLocaleString("pt-BR")}
								</option>
							))}
						</select>
					</label>
					<label>
						Ordem
						<select name="ordem" defaultValue={campo("ordem")}>
							<option value="">Mais recentes</option>
							<option value="menor">Menor preço</option>
							<option value="maior">Maior preço</option>
						</select>
					</label>
					<button>Buscar</button>
				</form>
			</section>
			<section className={estilo.lista} aria-label="Imóveis">
				<p className={estilo.total}>
					{achados.length === 1 ? "1 imóvel" : `${String(achados.length)} imóveis`} para {negocio}
				</p>
				<div className={estilo.grade}>
					{achados.map((imovel, posicao) => (
						<Cartao key={imovel.cod} imovel={imovel} cedo={posicao < 2} />
					))}
				</div>
				{!achados.length && (
					<p className={estilo.vazio}>
						Nenhum imóvel com esses filtros.{" "}
						<a href={whatsapp("Olá! Não achei no site o imóvel que procuro. Podem me ajudar?")}>
							Diga à equipe o que você procura
						</a>{" "}
						ou <Link href={`/prototipo/a?negocio=${negocio}`}>limpe os filtros</Link>.
					</p>
				)}
			</section>
			<section className={estilo.anuncie}>
				<h2>Ponha a placa da Garcia no seu imóvel</h2>
				<div>
					<p>Conte onde fica e se é para vender ou alugar. A equipe responde pelo WhatsApp.</p>
					<a href={whatsapp("Olá! Quero anunciar meu imóvel com a Garcia.")}>Anunciar meu imóvel</a>
				</div>
			</section>
		</main>
	);
}
