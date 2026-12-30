import Link from "next/link";
import { notFound } from "next/navigation";

import { showcaseDetailResponse } from "@crm/shared";

import { contagemExibida } from "@/lib/contagem";
import { formatarArea } from "@/lib/formatacao";
import { descricaoDaPrevia } from "@/lib/previa-imovel";
import { buscarVitrine, contato, moeda } from "@/lib/vitrine";

import BarraContato from "../../BarraContato";
import Galeria from "../../Galeria";
import MapaRegioes from "../../MapaRegioes";

/**
 * Title and description of a showcase property page.
 *
 * @param props - Page props.
 * @param props.params - Route parameters; `id` is the property's UUID.
 *
 * @returns The page metadata.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const resposta = await buscarVitrine(showcaseDetailResponse, `/${id}`);
	if (!resposta) return { title: "Imóvel", description: "Imóvel indisponível" };
	const imovel = resposta.dados;
	const titulo = imovel.titulo || "Imóvel";
	const descricao = descricaoDaPrevia(imovel);
	return {
		title: titulo,
		description: descricao,
		alternates: { canonical: `/site/imovel/${id}` },
		openGraph: {
			title: titulo,
			description: descricao,
			url: `/site/imovel/${id}`,
			images: imovel.fotos.slice(0, 1).map((foto) => foto.url),
		},
	};
}

/**
 * Showcase property page: gallery, facts, prices, region and contact.
 *
 * @param props - Page props.
 * @param props.params - Route parameters; `id` is the property's UUID.
 *
 * @returns The page.
 */
export default async function Imovel({ params }: { params: Promise<{ id: string }> }) {
	const resposta = await buscarVitrine(showcaseDetailResponse, `/${(await params).id}`);
	if (!resposta) notFound();
	const imovel = resposta.dados;
	const titulo = imovel.titulo || `${imovel.tipo_imovel} · ${imovel.codigo_referencia}`;
	// Um preço oculto chega nulo da API, como o não informado.
	const precos = (["venda", "aluguel"] as const)
		.filter((finalidade) => imovel.finalidade.includes(finalidade))
		.map((finalidade) => ({
			finalidade,
			rotulo: finalidade === "venda" ? "Valor de venda" : "Aluguel mensal",
			valor: imovel[`valor_${finalidade}`] ? moeda(imovel[`valor_${finalidade}`]) : "Sob consulta",
		}));
	const interesse = `Olá! Tenho interesse no imóvel ${imovel.codigo_referencia}: ${titulo}. Gostaria de mais informações e de agendar uma visita.`;
	return (
		<main id="conteudo" className="g-detail">
			<Link href="/site#imoveis" className="g-back">
				← Explorar imóveis
			</Link>
			<div className="g-detail-title">
				<div>
					<span className="g-eyebrow">
						{imovel.tipo_imovel.replaceAll("_", " ")} · CÓD. {imovel.codigo_referencia}
					</span>
					<h1>{titulo}</h1>
					<p>{[imovel.bairro, imovel.cidade, imovel.estado].filter(Boolean).join(" · ")}</p>
				</div>
				<div className="g-title-aside">
					<div className="g-title-prices" role="group" aria-label="Preço">
						{precos.length ?
							precos.map(({ finalidade, rotulo, valor }) => (
								<p key={finalidade}>
									<span>{rotulo}</span>
									<strong>{valor}</strong>
								</p>
							))
						:	<p>
								<strong>Sob consulta</strong>
							</p>
						}
					</div>
					<a
						className="g-button"
						href={contato(interesse)}
						target="_blank"
						rel="noopener noreferrer"
					>
						Tenho interesse ↗
					</a>
				</div>
			</div>
			<Galeria fotos={imovel.fotos} titulo={titulo} />
			<div className="g-detail-columns">
				<article>
					<div className="g-detail-facts">
						{[
							[formatarArea(imovel) ?? "—", "m²"],
							[contagemExibida(imovel.quartos, "oculta"), "quartos"],
							[contagemExibida(imovel.suites, "oculta"), "suítes"],
							[contagemExibida(imovel.banheiros, "oculta"), "banheiros"],
							[contagemExibida(imovel.vagas_garagem, "oculta"), "vagas"],
						]
							.filter(([valor]) => valor !== null)
							.map(([valor, rotulo]) => (
								<div key={rotulo}>
									<strong>{valor}</strong>
									<span>{rotulo}</span>
								</div>
							))}
					</div>
					<section>
						<h2>Um pouco mais sobre este imóvel</h2>
						<p className="g-description">
							{imovel.descricao ||
								"Converse com nossa equipe para conhecer todos os detalhes deste imóvel."}
						</p>
					</section>
					{imovel.caracteristicas.length > 0 && (
						<section>
							<h2>Feito para o seu dia a dia</h2>
							<ul className="g-features">
								{imovel.caracteristicas.map((caracteristica, posicao) => (
									<li key={posicao}>✓ {caracteristica}</li>
								))}
							</ul>
						</section>
					)}
					<section>
						<h2>Seu próximo bairro</h2>
						<p>{[imovel.bairro, imovel.cidade, imovel.estado].filter(Boolean).join(" · ")}</p>
						<p>Solicite o endereço e combine uma visita com nossa equipe.</p>
						<MapaRegioes detalhe regioes={imovel.regiao ? [imovel.regiao] : []} />
					</section>
				</article>
				<aside className="g-interest">
					<span className="g-eyebrow">SEU PRÓXIMO ENDEREÇO</span>
					{precos.map(({ finalidade, rotulo, valor }) => (
						<div className="g-detail-price" key={finalidade}>
							<span>{rotulo}</span>
							<strong>{valor}</strong>
						</div>
					))}
					{Number(imovel.valor_condominio) > 0 && (
						<p>
							Condomínio <b>{moeda(imovel.valor_condominio)}</b>
						</p>
					)}
					{Number(imovel.valor_iptu) > 0 && (
						<p>
							IPTU <b>{moeda(imovel.valor_iptu)}</b>
						</p>
					)}
					<a
						className="g-button"
						href={contato(
							`Olá! Gostaria de agendar uma visita ao imóvel ${imovel.codigo_referencia}: ${titulo}.`,
						)}
						target="_blank"
						rel="noopener noreferrer"
					>
						Agendar uma visita ↗
					</a>
					<a className="g-contact-phone" href="tel:+5583998965113">
						(83) 99896-5113
					</a>
					<small>
						Valores, encargos e disponibilidade sujeitos a confirmação. O agendamento será combinado
						com a equipe.
					</small>
				</aside>
			</div>
			<BarraContato mensagem={interesse} />
		</main>
	);
}
