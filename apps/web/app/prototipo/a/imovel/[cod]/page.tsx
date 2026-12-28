import Link from "next/link";
import { notFound } from "next/navigation";

import { imoveis, interesse, medidas, parecidos, preco, titulo } from "../../../dados";
import Formulario from "../../../Formulario";
import Fotos from "../../../Fotos";
import estilo from "../../a.module.css";
import Cartao from "../../Cartao";

/** Ficha do imóvel da versão A. */
export default async function Ficha({ params }: { params: Promise<{ cod: string }> }) {
	const { cod } = await params;
	const imovel = imoveis.find((candidato) => candidato.cod === cod);
	if (!imovel) notFound();
	return (
		<main className={estilo.ficha}>
			<Link href={`/prototipo/a?negocio=${imovel.negocio}`}>Voltar aos imóveis</Link>
			<Fotos fotos={imovel.fotos} titulo={titulo(imovel)} classe={estilo.fotos} />
			<div className={estilo.colunas}>
				<article>
					<h1>{titulo(imovel)}</h1>
					<p className={estilo.edificio}>
						{[imovel.edificio, imovel.cidade, `código ${imovel.cod}`].filter(Boolean).join(", ")}
					</p>
					<ul className={estilo.medidas}>
						{medidas(imovel).map((medida) => (
							<li key={medida}>{medida}</li>
						))}
					</ul>
					<p className={estilo.descricao}>{imovel.descricao}</p>
					{imovel.caracteristicas.length > 0 && (
						<>
							<h2>O que tem</h2>
							<ul className={estilo.tem}>
								{imovel.caracteristicas.map((item) => (
									<li key={item}>{item}</li>
								))}
							</ul>
						</>
					)}
				</article>
				<aside>
					<strong className={estilo.placaPreco} data-negocio={imovel.negocio}>
						{preco(imovel)}
					</strong>
					<a className={estilo.zapGrande} href={interesse(imovel)}>
						Perguntar no WhatsApp
					</a>
					<h2>Prefere que a gente ligue?</h2>
					<Formulario
						classe={estilo.formulario}
						mensagem={`Tenho interesse no imóvel ${imovel.cod}.`}
					/>
				</aside>
			</div>
			<section>
				<h2>Parecidos com este</h2>
				<div className={estilo.gradeSimples}>
					{parecidos(imovel).map((outro) => (
						<Cartao key={outro.cod} imovel={outro} />
					))}
				</div>
			</section>
			<div className={estilo.barra}>
				<b>{preco(imovel)}</b>
				<a href={interesse(imovel)}>WhatsApp</a>
			</div>
		</main>
	);
}
