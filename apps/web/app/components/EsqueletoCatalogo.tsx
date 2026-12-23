const CARTOES = ["primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto"];

/**
 * Outline of the catalog (toolbar, cards and map) shown until its data arrives. It draws the same
 * elements as `CatalogoImoveis`, inert, so nothing moves when the page is ready; what depends on
 * the user's role only keeps its space. Screen readers get just the status text.
 *
 * @param props - Component props.
 * @param props.titulo - Heading of the catalog being opened.
 * @param props.arquivo - Whether this is the archive catalog, which has a line about the period.
 *
 * @returns The rendered element.
 */
export default function EsqueletoCatalogo({
	titulo,
	arquivo = false,
}: {
	titulo: string;
	arquivo?: boolean;
}) {
	return (
		<main className="crm-catalog-main" aria-busy="true">
			<p role="status" className="sr-only">
				Carregando imóveis…
			</p>
			<div className="crm-catalog" aria-hidden="true" inert>
				{arquivo && <small className="crm-archive-period">&nbsp;</small>}
				<div className="crm-catalog-toolbar">
					<h1>{titulo}</h1>
					<input placeholder="Código, bairro, cidade, tipo, finalidade…" />
					<button type="button" className="crm-primary">
						Aplicar
					</button>
					<button type="button" className="crm-secondary">
						Filtros avançados <span className="crm-chevron" />
					</button>
					<span className="crm-primary invisible">
						＋ {arquivo ? "Novo registro" : "Novo imóvel"}
					</span>
				</div>
				<div className="crm-catalog-meta">
					<div className="crm-modalidades-rapidas">
						<button type="button" aria-pressed className="crm-modalidade-venda">
							Venda
						</button>
						<button type="button" aria-pressed className="crm-modalidade-aluguel">
							Aluguel
						</button>
						<button type="button" aria-pressed className="crm-modalidade-temporada">
							Temporada
						</button>
					</div>
					<span>Carregando…</span>
					<div className="invisible">
						<button type="button">Visão geral</button>
						<button type="button">Ocultar mapa</button>
					</div>
				</div>
				<div className="crm-catalog-body">
					<div className="crm-catalog-results">
						<div className="crm-compact-grid">
							{CARTOES.map((cartao) => (
								<div key={cartao} className="crm-property crm-esqueleto-cartao">
									<div className="crm-property-image crm-esqueleto" />
									<div className="crm-property-info">
										<span className="crm-esqueleto" />
										<span className="crm-esqueleto" />
										<span className="crm-esqueleto" />
									</div>
								</div>
							))}
						</div>
					</div>
					<div className="crm-map-pane" />
				</div>
			</div>
		</main>
	);
}
