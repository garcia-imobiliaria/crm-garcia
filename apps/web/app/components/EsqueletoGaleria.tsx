const CARTOES = ["primeiro", "segundo", "terceiro", "quarto"];

/**
 * Outline of the photo gallery shown until the property arrives. It uses the same elements and
 * classes as `GaleriaImovel`, inert, and is the same for every role. Screen readers get just the
 * status text.
 *
 * @returns The rendered element.
 */
export default function EsqueletoGaleria() {
	return (
		<>
			<p role="status" className="sr-only">
				Carregando fotos…
			</p>
			<div className="crm-esqueleto-pagina" aria-hidden="true" inert>
				<section className="mb-8 rounded-lg bg-(--fundo-ffffff) p-4 shadow-sm">
					<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
						<h2 className="font-semibold">
							<span className="crm-esqueleto crm-esqueleto-texto w-44" />
						</h2>
						<span className="crm-primary invisible">Adicionar fotos</span>
					</div>
					<p className="mb-4 text-sm">
						<span className="crm-esqueleto crm-esqueleto-texto w-4/5" />
					</p>
					<div className="crm-media-toolbar">
						<span className="crm-esqueleto crm-esqueleto-texto w-48" />
					</div>
					<div className="crm-media-grid">
						{CARTOES.map((cartao) => (
							<div key={cartao} className="crm-media-card">
								<span className="crm-esqueleto h-40 w-full" />
								<div className="crm-media-controls">
									<span className="crm-esqueleto h-14" />
									<span className="crm-esqueleto h-14" />
									<span className="crm-esqueleto h-8" />
								</div>
							</div>
						))}
					</div>
				</section>
			</div>
		</>
	);
}
