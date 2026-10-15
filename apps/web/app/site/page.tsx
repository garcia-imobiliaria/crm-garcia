import Link from "next/link";
import Image from "next/image";
import MapaRegioes from "./MapaRegioes";
import FatosImovel from "./FatosImovel";
import { buscarVitrine, contato, moeda } from "@/lib/vitrine";
import { showcaseListResponse } from "@crm/shared";
import type { ParametrosBusca, RespostaVitrine } from "@/lib/tipos";

/**
 * Showcase home: hero, filters, region map and the property list.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function Site({ searchParams }: { searchParams: Promise<ParametrosBusca> }) {
	const s = await searchParams,
		p = new URLSearchParams();
	for (const k of ["busca", "finalidade", "tipo", "quartos", "max", "page", "regiao"])
		if (typeof s[k] === "string" && s[k]) p.set(k, s[k]);
	let r: RespostaVitrine | null | undefined, erro: string | undefined;
	try {
		r = await buscarVitrine(showcaseListResponse, `?${p.toString()}`);
	} catch (e) {
		erro = e instanceof Error ? e.message : String(e);
	}
	const fotos = r?.dados.flatMap((i) => i.fotos) ?? [],
		capa = fotos[0]?.url;
	const pagina = (n: number) => {
		const q = new URLSearchParams(p);
		q.set("page", String(n));
		return `/site?${q.toString()}#imoveis`;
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
					{capa ? (
						<Image
							src={capa}
							alt="Conheça os imóveis disponíveis na Garcia"
							fill
							unoptimized
							preload
							sizes="50vw"
						/>
					) : (
						<div className="g-architecture" aria-hidden="true">
							⌂
						</div>
					)}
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
					<span>{r ? `${r.total} imóveis disponíveis` : "Nosso acervo"}</span>
				</div>
				<form key={p.toString()} method="get" action="/site#imoveis" className="g-search">
					<label>
						Quero
						<select name="finalidade" defaultValue={s.finalidade || ""}>
							<option value="">Comprar ou alugar</option>
							<option value="venda">Comprar</option>
							<option value="aluguel">Alugar</option>
						</select>
					</label>
					<label className="g-search-location">
						Onde você quer estar?
						<input
							name="busca"
							defaultValue={s.busca || ""}
							placeholder="Cidade, bairro ou código"
						/>
					</label>
					<label>
						Tipo
						<select name="tipo" defaultValue={s.tipo || ""}>
							<option value="">Todos os tipos</option>
							{(
								r?.tipos ?? [
									"apartamento",
									"casa",
									"terreno",
									"cobertura",
									"flat",
									"sala_comercial",
									"galpao",
								]
							).map((t) => (
								<option key={t} value={t}>
									{t.replaceAll("_", " ")}
								</option>
							))}
						</select>
					</label>
					<label>
						Quartos
						<select name="quartos" defaultValue={s.quartos || ""}>
							<option value="">Qualquer</option>
							{[1, 2, 3, 4].map((n) => (
								<option key={n} value={n}>
									{n} ou mais
								</option>
							))}
						</select>
					</label>
					<button className="g-button">Buscar imóveis ↗</button>
				</form>
				{p.size > 0 && (
					<Link className="g-clear" href="/site#imoveis">
						Limpar filtros ×
					</Link>
				)}
				<div className="g-catalog-map">
					<div>
						{erro ? (
							<div className="g-empty" role="alert">
								<h3>Não conseguimos carregar o acervo</h3>
								<p>{erro}</p>
								<a href="/site">Tentar novamente</a>
							</div>
						) : !r?.dados.length ? (
							<div className="g-empty">
								<h3>Ainda não encontramos o seu próximo endereço.</h3>
								<p>Experimente outros filtros ou conte à nossa equipe o que você procura.</p>
								<a href={contato()} className="g-button">
									Conversar com a Garcia
								</a>
							</div>
						) : (
							<div className="g-grid">
								{r.dados.map((i) => (
									<Link href={`/site/imovel/${i.id}`} className="g-card" key={i.id}>
										<div className="g-card-photo">
											{i.fotos[0] ? (
												<Image
													src={i.fotos[0].url}
													alt={i.titulo || i.tipo_imovel}
													fill
													sizes="(max-width:700px) 100vw,33vw"
													unoptimized
												/>
											) : (
												<div className="g-placeholder">Foto em breve</div>
											)}
											<div className="g-badges">
												{i.finalidade
													.split("_")
													.filter((f) => ["venda", "aluguel"].includes(f))
													.map((f) => (
														<span key={f}>{f === "venda" ? "À venda" : "Para alugar"}</span>
													))}
											</div>
											<span className="g-card-arrow">↗</span>
										</div>
										<div className="g-card-body">
											<small>{[i.bairro, i.cidade].filter(Boolean).join(" · ")}</small>
											<h3>{i.titulo || `${i.tipo_imovel} · ${i.codigo_referencia}`}</h3>
											<FatosImovel imovel={i} />
											<div className="g-price">
												{i.finalidade.includes("venda") && (
													<p>{i.valor_venda ? moeda(i.valor_venda) : "Venda sob consulta"}</p>
												)}
												{i.finalidade.includes("aluguel") && (
													<p>
														{i.valor_aluguel ? moeda(i.valor_aluguel) : "Aluguel sob consulta"}
														<small> / mês</small>
													</p>
												)}
											</div>
										</div>
									</Link>
								))}
							</div>
						)}
						{r && r.paginas > 1 && (
							<nav className="g-pagination" aria-label="Paginação">
								{r.page > 1 && <Link href={pagina(r.page - 1)}>← Anterior</Link>}
								<span>
									Página {r.page} de {r.paginas}
								</span>
								{r.page < r.paginas && <Link href={pagina(r.page + 1)}>Próxima →</Link>}
							</nav>
						)}
					</div>
					<MapaRegioes regioes={r?.regioes ?? []} filtros={p.toString()} />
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
		</main>
	);
}
