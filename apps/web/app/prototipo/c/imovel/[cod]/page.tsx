import Link from "next/link";
import { notFound } from "next/navigation";

import { imoveis, interesse, medidas, parecidos, preco, titulo } from "../../../dados";
import Formulario from "../../../Formulario";
import Fotos from "../../../Fotos";
import estilo from "../../c.module.css";
import Chave from "../../Chave";

/** Ficha do imóvel da versão C: a etiqueta da chave guarda preço e contato. */
export default async function Ficha({ params }: { params: Promise<{ cod: string }> }) {
	const { cod } = await params;
	const imovel = imoveis.find((candidato) => candidato.cod === cod);
	if (!imovel) notFound();
	return (
		<main className={estilo.ficha}>
			<div className={estilo.colunas}>
				<div>
					<Link href="/prototipo/c#livro">Voltar ao livro</Link>
					<h1>{titulo(imovel)}</h1>
					<p>{[imovel.edificio, imovel.cidade].filter(Boolean).join(", ")}</p>
					<Fotos fotos={imovel.fotos} titulo={titulo(imovel)} classe={estilo.fotos} />
					<dl className={estilo.medidas}>
						{medidas(imovel).map((medida) => {
							const [valor, ...nome] = medida.split(" ");
							return (
								<div key={medida}>
									<dt>{nome.join(" ")}</dt>
									<dd>{valor}</dd>
								</div>
							);
						})}
					</dl>
					<p className={estilo.descricao}>{imovel.descricao}</p>
					{imovel.caracteristicas.length > 0 && (
						<p className={estilo.descricao}>
							<b>Também tem:</b> {imovel.caracteristicas.join(", ").toLowerCase()}.
						</p>
					)}
				</div>
				<aside className={estilo.etiqueta}>
					<span className={estilo.numero}>
						<span>Chave</span> {imovel.cod}
					</span>
					<strong>{preco(imovel)}</strong>
					<a className={estilo.zap} href={interesse(imovel)}>
						Pedir a chave para visitar
					</a>
					<p>Ou deixe seu telefone, que a equipe liga:</p>
					<Formulario
						classe={estilo.formulario}
						mensagem={`Quero visitar o imóvel ${imovel.cod}.`}
					/>
				</aside>
			</div>
			<section className={estilo.quadro}>
				<h2>Outras chaves parecidas</h2>
				<ul className={estilo.ganchos}>
					{parecidos(imovel).map((outro) => (
						<li key={outro.cod}>
							<Chave imovel={outro} />
						</li>
					))}
				</ul>
			</section>
			<div className={estilo.barra}>
				<b>{preco(imovel)}</b>
				<a className={estilo.zap} href={interesse(imovel)}>
					Pedir visita
				</a>
			</div>
		</main>
	);
}
