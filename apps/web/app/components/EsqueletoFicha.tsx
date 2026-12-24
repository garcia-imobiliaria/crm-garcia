const FATOS = ["primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto"];
const BLOCOS = ["precos", "descricao"];

/**
 * Outline of the property page (toolbar, photos, title and facts) shown until the property arrives.
 * It uses the same elements and classes as `FichaImovel`, inert, and is the same for every role;
 * what depends on the role only keeps its space. Screen readers get just the status text.
 *
 * @returns The rendered element.
 */
export default function EsqueletoFicha() {
	return (
		<main className="crm-detail-main" aria-busy="true">
			<p role="status" className="sr-only">
				Carregando imóvel…
			</p>
			<div className="crm-detail crm-esqueleto-pagina" aria-hidden="true" inert>
				<nav className="crm-detail-nav">
					<span className="crm-secondary crm-back-button">← Voltar aos imóveis</span>
				</nav>
				<section className="crm-hero-gallery crm-esqueleto" />
				<div className="crm-gallery-footer">
					<span className="crm-secondary invisible">Editar mídia ↗</span>
				</div>
				<div className="crm-detail-heading">
					<div className="grow">
						<p className="crm-eyebrow">
							<span className="crm-esqueleto crm-esqueleto-texto w-48" />
						</p>
						<div className="crm-title-tags">
							<h1 className="w-4/5 md:w-3/5">
								<span className="crm-esqueleto crm-esqueleto-texto" />
							</h1>
							<span className="crm-status-tag crm-esqueleto w-24">&nbsp;</span>
							<span className="crm-business-tag crm-esqueleto w-16">&nbsp;</span>
						</div>
						<p className="crm-permuta">
							<span className="crm-esqueleto crm-esqueleto-texto w-40" />
						</p>
						<p>
							<span className="crm-esqueleto crm-esqueleto-texto w-64 max-w-full" />
						</p>
						<p>
							<span className="crm-esqueleto crm-esqueleto-texto w-52 max-w-full" />
						</p>
					</div>
				</div>
				<div className="crm-detail-facts">
					{FATOS.map((fato) => (
						<div key={fato}>
							<strong>
								<span className="crm-esqueleto crm-esqueleto-texto mx-auto w-12" />
							</strong>
							<span>
								<span className="crm-esqueleto crm-esqueleto-texto mx-auto w-16" />
							</span>
						</div>
					))}
				</div>
				<div className="crm-detail-columns">
					<div className="crm-detail-primary">
						{BLOCOS.map((bloco) => (
							<section key={bloco} className="crm-sheet">
								<h2>
									<span className="crm-esqueleto crm-esqueleto-texto w-40" />
								</h2>
								<span className="crm-esqueleto h-28" />
							</section>
						))}
					</div>
					<aside className="crm-detail-secondary">
						<section className="crm-sheet">
							<h2>
								<span className="crm-esqueleto crm-esqueleto-texto w-40" />
							</h2>
							<span className="crm-esqueleto h-16" />
						</section>
					</aside>
				</div>
			</div>
		</main>
	);
}
