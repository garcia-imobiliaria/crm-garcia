import Link from "next/link";

import { showcaseListResponse } from "@crm/shared";

import { buscarVitrine, contato, moeda } from "@/lib/vitrine";

import BarraContato from "./BarraContato";
import FatosImovel from "./FatosImovel";
import FotoSite from "./FotoSite";
import MapaRegioes from "./MapaRegioes";

import type { ParametrosBusca, RespostaVitrine } from "@/lib/tipos";

// The site domain serves this page at its root; filters in the query string are the same page.
export const metadata = { alternates: { canonical: "/" } };

/**
 * Showcase home: hero, filters, region map and the property list.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function Site({ searchParams }: { searchParams: Promise<ParametrosBusca> }) {
	const parametrosBusca = await searchParams,
		parametros = new URLSearchParams();
	for (const chave of ["busca", "finalidade", "tipo", "quartos", "max", "page", "regiao"])
		if (typeof parametrosBusca[chave] === "string" && parametrosBusca[chave])
			parametros.set(chave, parametrosBusca[chave]);
	let resposta: RespostaVitrine | null | undefined, erro: string | undefined;
	try {
		resposta = await buscarVitrine(showcaseListResponse, `?${parametros.toString()}`);
	} catch (falha) {
		erro = falha instanceof Error ? falha.message : String(falha);
	}
	const fotos = resposta?.dados.flatMap((imovel) => imovel.fotos) ?? [],
		capa = fotos[0]?.url;
	const pagina = (numero: number) => {
		const consulta = new URLSearchParams(parametros);
		consulta.set("page", String(numero));
		return `/site?${consulta.toString()}#imoveis`;
	};
	return (
		<main id="conteudo">
			<section className="g-hero">
				<div className="g-hero-copy">
					<span className="g-eyebrow">GARCIA · NEGÓCIOS IMOBILIÁRIOS</span>
					<h1>
						Um novo endereço.
						<br />
						<em>Novas possibilidades.</em>
					</h1>
					<p>
						Encontre seu lugar em João Pessoa, Cabedelo e na Paraíba. Nós ajudamos você a dar o
						próximo passo.
					</p>
					<a href="#imoveis" className="g-text-link">
						Explore nossos imóveis <span>↓</span>
					</a>
				</div>
				<div className="g-hero-photo">
					{capa ?
						<FotoSite
							src={capa}
							alt="Conheça os imóveis disponíveis na Garcia"
							fill
							preload
							sizes="(max-width:650px) 90vw,45vw"
						/>
					:	<div className="g-architecture" aria-hidden="true">
							⌂
						</div>
					}
					<div className="g-photo-note">
						<span>PARA MORAR. PARA INVESTIR.</span>
						<strong>O seu lugar está aqui.</strong>
					</div>
				</div>
			</section>
			<section className="g-discover" id="imoveis">
				<div className="g-section-heading">
					<div>
						<span className="g-eyebrow">ESCOLHA SEU PRÓXIMO PASSO</span>
						<h2>Encontre o imóvel que combina com você</h2>
					</div>
					<span>{resposta ? `${resposta.total} imóveis disponíveis` : "Nosso acervo"}</span>
				</div>
				<form key={parametros.toString()} method="get" action="/site#imoveis" className="g-search">
					<label>
						Quero
						<select name="finalidade" defaultValue={parametrosBusca.finalidade || ""}>
							<option value="">Comprar ou alugar</option>
							<option value="venda">Comprar</option>
							<option value="aluguel">Alugar</option>
						</select>
					</label>
					<label className="g-search-location">
						Onde você quer estar?
						<input
							name="busca"
							defaultValue={parametrosBusca.busca || ""}
							placeholder="Cidade, bairro ou código"
						/>
					</label>
					<label>
						Tipo
						<select name="tipo" defaultValue={parametrosBusca.tipo || ""}>
							<option value="">Todos os tipos</option>
							{(
								resposta?.tipos ?? [
									"apartamento",
									"casa",
									"terreno",
									"cobertura",
									"flat",
									"sala_comercial",
									"galpao",
								]
							).map((tipo) => (
								<option key={tipo} value={tipo}>
									{tipo.replaceAll("_", " ")}
								</option>
							))}
						</select>
					</label>
					<label>
						Quartos
						<select name="quartos" defaultValue={parametrosBusca.quartos || ""}>
							<option value="">Qualquer</option>
							{[1, 2, 3, 4].map((quartos) => (
								<option key={quartos} value={quartos}>
									{quartos} ou mais
								</option>
							))}
						</select>
					</label>
					<button className="g-button">Buscar imóveis ↗</button>
				</form>
				{parametros.size > 0 && (
					<Link className="g-clear" href="/site#imoveis">
						Limpar filtros ×
					</Link>
				)}
				<div className="g-catalog-map">
					<div>
						{erro ?
							<div className="g-empty" role="alert">
								<h3>Não conseguimos carregar o acervo</h3>
								<p>{erro}</p>
								<form method="get" action="/site">
									<button className="g-button">Tentar novamente</button>
								</form>
							</div>
						: !resposta?.dados.length ?
							<div className="g-empty">
								<h3>Ainda não encontramos o seu próximo endereço.</h3>
								<p>Experimente outros filtros ou conte à nossa equipe o que você procura.</p>
								<a href={contato()} className="g-button" target="_blank" rel="noopener noreferrer">
									Conversar com a Garcia
								</a>
							</div>
						:	<div className="g-grid">
								{resposta.dados.map((imovel) => (
									<Link href={`/site/imovel/${imovel.id}`} className="g-card" key={imovel.id}>
										<div className="g-card-photo">
											{imovel.fotos[0] ?
												<FotoSite
													src={imovel.fotos[0].url}
													alt={imovel.titulo || imovel.tipo_imovel}
													fill
													sizes="(max-width:650px) 90vw,(max-width:1050px) 45vw,360px"
												/>
											:	<div className="g-placeholder">Foto em breve</div>}
											<div className="g-badges">
												{imovel.finalidade
													.split("_")
													.filter((finalidade) => ["venda", "aluguel"].includes(finalidade))
													.map((finalidade) => (
														<span key={finalidade}>
															{finalidade === "venda" ? "À venda" : "Para alugar"}
														</span>
													))}
											</div>
											<span className="g-card-arrow">↗</span>
										</div>
										<div className="g-card-body">
											<small>{[imovel.bairro, imovel.cidade].filter(Boolean).join(" · ")}</small>
											<h3>
												{imovel.titulo || `${imovel.tipo_imovel} · ${imovel.codigo_referencia}`}
											</h3>
											<FatosImovel imovel={imovel} />
											<div className="g-price">
												{imovel.finalidade.includes("venda") && (
													<p>
														{imovel.valor_venda ? moeda(imovel.valor_venda) : "Venda sob consulta"}
													</p>
												)}
												{imovel.finalidade.includes("aluguel") && (
													<p>
														{imovel.valor_aluguel ?
															moeda(imovel.valor_aluguel)
														:	"Aluguel sob consulta"}
														<small> / mês</small>
													</p>
												)}
											</div>
										</div>
									</Link>
								))}
							</div>
						}
						{resposta && resposta.paginas > 1 && (
							<nav className="g-pagination" aria-label="Paginação">
								{resposta.page > 1 && <Link href={pagina(resposta.page - 1)}>← Anterior</Link>}
								<span>
									Página {resposta.page} de {resposta.paginas}
								</span>
								{resposta.page < resposta.paginas && (
									<Link href={pagina(resposta.page + 1)}>Próxima →</Link>
								)}
							</nav>
						)}
					</div>
					<MapaRegioes regioes={resposta?.regioes ?? []} filtros={parametros.toString()} />
				</div>
			</section>
			<section className="g-contact">
				<div>
					<span className="g-eyebrow">DO PRIMEIRO CONTATO À PRÓXIMA CHAVE</span>
					<h2>
						Uma conversa pode abrir
						<br />
						muitas portas.
					</h2>
					<p>
						Quer comprar, alugar ou anunciar? Conte com a Garcia para encontrar o próximo caminho.
					</p>
				</div>
				<a
					className="g-button g-button-light"
					href={contato()}
					target="_blank"
					rel="noopener noreferrer"
				>
					Converse com nossa equipe ↗
				</a>
			</section>
			<BarraContato />
		</main>
	);
}
