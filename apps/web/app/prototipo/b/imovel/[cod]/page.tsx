import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { foto, imoveis, interesse, medidas, parecidos, preco, titulo } from "../../../dados";
import Formulario from "../../../Formulario";
import Fotos from "../../../Fotos";
import estilo from "../../b.module.css";
import Cartao from "../../Cartao";
import { PRAIAS } from "../../lugares";

/** Ficha do imóvel da versão B: a vista abre a página e a faixa da orla diz onde ele está. */
export default async function Ficha({ params }: { params: Promise<{ cod: string }> }) {
	const { cod } = await params;
	const imovel = imoveis.find((candidato) => candidato.cod === cod);
	if (!imovel) notFound();
	return (
		<main className={estilo.ficha}>
			<div className={estilo.vista}>
				<Image src={foto(imovel.fotos[0])} alt={titulo(imovel)} fill sizes="100vw" preload />
			</div>
			<div className={estilo.colunas}>
				<article>
					<h1>{titulo(imovel)}</h1>
					<p>
						{[imovel.edificio, imovel.cidade, `código ${imovel.cod}`].filter(Boolean).join(", ")}
					</p>
					<p className={estilo.medidas}>{medidas(imovel).join(", ")}</p>
					<p className={estilo.descricao}>{imovel.descricao}</p>
				</article>
				<aside>
					<strong>{preco(imovel)}</strong>
					<a className={estilo.zap} href={interesse(imovel)}>
						Combinar uma visita
					</a>
					<details>
						<summary>Prefiro que me liguem</summary>
						<Formulario
							classe={estilo.formulario}
							mensagem={`Tenho interesse no imóvel ${imovel.cod}.`}
						/>
					</details>
				</aside>
			</div>
			<ol className={estilo.regua} aria-label="Onde fica, de norte a sul">
				{PRAIAS.map(({ nome }) => (
					<li key={nome} aria-current={nome === imovel.bairro ? "location" : undefined}>
						<Link href={`/prototipo/b?bairro=${encodeURIComponent(nome)}#imoveis`}>{nome}</Link>
					</li>
				))}
			</ol>
			<Fotos fotos={imovel.fotos.slice(1)} titulo={titulo(imovel)} classe={estilo.fotos} />
			{imovel.caracteristicas.length > 0 && (
				<section className={estilo.tem}>
					<h2>No imóvel e no prédio</h2>
					<p>{imovel.caracteristicas.join(", ")}.</p>
				</section>
			)}
			<section className={estilo.lista}>
				<h2>Perto deste ou no mesmo preço</h2>
				<div className={estilo.grade}>
					{parecidos(imovel).map((outro) => (
						<Cartao key={outro.cod} imovel={outro} />
					))}
				</div>
			</section>
			<div className={estilo.barra}>
				<b>{preco(imovel)}</b>
				<a className={estilo.zap} href={interesse(imovel)}>
					Combinar visita
				</a>
			</div>
		</main>
	);
}
