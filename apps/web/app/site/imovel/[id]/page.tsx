import Link from "next/link";
import { notFound } from "next/navigation";

import { showcaseDetailResponse } from "@crm/shared";

import { buscarVitrine, contato, moeda } from "@/lib/vitrine";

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
	const r = await buscarVitrine(showcaseDetailResponse, "/" + (await params).id);
	return {
		title: r?.dados.titulo || "Imóvel",
		description:
			r ?
				`${r.dados.tipo_imovel} em ${r.dados.bairro || ""}, ${r.dados.cidade || "Paraíba"}. Conheça os detalhes e fale com a Garcia.`
			:	"Imóvel indisponível",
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
	const r = await buscarVitrine(showcaseDetailResponse, "/" + (await params).id);
	if (!r) notFound();
	const i = r.dados;
	const titulo = i.titulo || `${i.tipo_imovel} · ${i.codigo_referencia}`;
	return (
		<main id="conteudo" className="g-detail">
			<Link href="/site#imoveis" className="g-back">
				← Explorar imóveis
			</Link>
			<div className="g-detail-title">
				<div>
					<span className="g-eyebrow">
						{i.tipo_imovel.replaceAll("_", " ")} · CÓD. {i.codigo_referencia}
					</span>
					<h1>{titulo}</h1>
					<p>{[i.bairro, i.cidade, i.estado].filter(Boolean).join(" · ")}</p>
				</div>
				<a
					className="g-button"
					href={contato(
						`Olá! Tenho interesse no imóvel ${i.codigo_referencia}: ${titulo}. Gostaria de mais informações e de agendar uma visita.`,
					)}
					target="_blank"
					rel="noopener noreferrer"
				>
					Tenho interesse ↗
				</a>
			</div>
			<Galeria fotos={i.fotos} titulo={titulo} />
			<div className="g-detail-columns">
				<article>
					<div className="g-detail-facts">
						{[
							[Number(i.area_util || i.area_total) || "—", "m²"],
							[i.quartos ?? "—", "quartos"],
							[i.suites ?? "—", "suítes"],
							[i.banheiros ?? "—", "banheiros"],
							[i.vagas_garagem ?? "—", "vagas"],
						].map(([n, t]) => (
							<div key={t}>
								<strong>{n}</strong>
								<span>{t}</span>
							</div>
						))}
					</div>
					<section>
						<h2>Um pouco mais sobre este imóvel</h2>
						<p className="g-description">
							{i.descricao ||
								"Converse com nossa equipe para conhecer todos os detalhes deste imóvel."}
						</p>
					</section>
					{i.caracteristicas.length > 0 && (
						<section>
							<h2>Feito para o seu dia a dia</h2>
							<ul className="g-features">
								{i.caracteristicas.map((c, n) => (
									<li key={n}>✓ {c}</li>
								))}
							</ul>
						</section>
					)}
					<section>
						<h2>Seu próximo bairro</h2>
						<p>{[i.bairro, i.cidade, i.estado].filter(Boolean).join(" · ")}</p>
						<p>Solicite o endereço e combine uma visita com nossa equipe.</p>
						<MapaRegioes detalhe regioes={i.regiao ? [i.regiao] : []} />
					</section>
				</article>
				<aside className="g-interest">
					<span className="g-eyebrow">SEU PRÓXIMO ENDEREÇO</span>
					{(["venda", "aluguel"] as const)
						.filter((c) => i.finalidade.includes(c))
						.map((c) => (
							<div className="g-detail-price" key={c}>
								<span>{c === "venda" ? "Valor de venda" : "Aluguel mensal"}</span>
								<strong>{i[`valor_${c}`] ? moeda(i[`valor_${c}`]) : "Sob consulta"}</strong>
							</div>
						))}
					{Number(i.valor_condominio) > 0 && (
						<p>
							Condomínio <b>{moeda(i.valor_condominio)}</b>
						</p>
					)}
					{Number(i.valor_iptu) > 0 && (
						<p>
							IPTU <b>{moeda(i.valor_iptu)}</b>
						</p>
					)}
					<a
						className="g-button"
						href={contato(
							`Olá! Gostaria de agendar uma visita ao imóvel ${i.codigo_referencia}: ${titulo}.`,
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
		</main>
	);
}
