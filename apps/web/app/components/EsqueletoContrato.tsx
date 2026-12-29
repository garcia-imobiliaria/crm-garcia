const CARTOES = ["garantia", "imovel", "participantes"];

/**
 * Outline of the contract form shown until its settings and options arrive. It uses the same
 * elements and classes as `ContratoEditor`, inert, and is the same for every role and modality,
 * because it is prefetched before the address is read. Screen readers get just the status text.
 *
 * @returns The rendered element.
 */
export default function EsqueletoContrato() {
	return (
		<main>
			<p role="status" className="sr-only">
				Carregando contrato…
			</p>
			<div className="crm-esqueleto-pagina" aria-hidden="true" inert>
				<span className="crm-secondary">← Voltar aos contratos</span>
				<div className="crm-page-heading">
					<div>
						<h1>
							<span className="crm-esqueleto crm-esqueleto-texto w-64" />
						</h1>
						<p>
							<span className="crm-esqueleto crm-esqueleto-texto w-72" />
						</p>
					</div>
				</div>
				<div className="crm-contract-layout">
					<div className="crm-contract-form">
						{CARTOES.map((cartao) => (
							<section key={cartao} className="crm-form-card">
								<header>
									<h2>
										<span className="crm-esqueleto crm-esqueleto-texto w-48" />
									</h2>
								</header>
								<span className="crm-esqueleto h-12" />
							</section>
						))}
					</div>
					<div className="crm-contract-sidebar">
						<section className="crm-sheet">
							<h2>
								<span className="crm-esqueleto crm-esqueleto-texto w-32" />
							</h2>
							<span className="crm-esqueleto h-12" />
						</section>
					</div>
				</div>
			</div>
		</main>
	);
}
