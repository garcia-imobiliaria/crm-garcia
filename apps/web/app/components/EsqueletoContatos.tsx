const CARTOES = [
	"primeiro",
	"segundo",
	"terceiro",
	"quarto",
	"quinto",
	"sexto",
	"setimo",
	"oitavo",
	"nono",
	"decimo",
];

/**
 * Outline of the contact cards shown until the list arrives. It uses the same elements and classes
 * as `ContatosPainel`, inert, so nothing moves when the contacts replace it. Screen readers get
 * just the status text.
 *
 * @returns The rendered element.
 */
export default function EsqueletoContatos() {
	return (
		<>
			<p role="status" className="sr-only">
				Carregando contatos…
			</p>
			<div className="crm-contacts-split" aria-hidden="true" inert>
				<div className="crm-contacts-grid">
					{CARTOES.map((cartao) => (
						<div key={cartao} className="crm-sheet crm-contact-card crm-esqueleto-contato">
							<div className="crm-contact-card-title">
								<span className="crm-contact-avatar crm-esqueleto" />
								<div className="grow">
									<h2>
										<span className="crm-esqueleto crm-esqueleto-texto" />
									</h2>
									<small>
										<span className="crm-esqueleto crm-esqueleto-texto w-6" />
									</small>
								</div>
							</div>
							<p className="crm-contact-channel">
								<span className="crm-esqueleto crm-esqueleto-texto w-3/5" />
							</p>
							<div className="crm-contact-tags">
								<span className="crm-esqueleto w-16">&nbsp;</span>
							</div>
						</div>
					))}
				</div>
				<div className="crm-contact-preview">
					<div className="crm-contact-placeholder">Nenhum contato selecionado</div>
				</div>
			</div>
		</>
	);
}
