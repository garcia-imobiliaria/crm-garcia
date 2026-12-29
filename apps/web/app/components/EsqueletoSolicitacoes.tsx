const CARTOES = ["primeira", "segunda", "terceira"];

/**
 * Outline of a request screen shown until its data arrives: the real title and inert blocks with
 * the classes of the cards. It is prefetched before the role is checked, so it is the same for
 * everyone.
 *
 * @param props - Component props.
 * @param props.titulo - Title of the page.
 * @param props.resumo - Whether the page is the summary with two cards, not a list.
 *
 * @returns The rendered element.
 */
export default function EsqueletoSolicitacoes({
	titulo,
	resumo = false,
}: {
	titulo: string;
	resumo?: boolean;
}) {
	return (
		<main className={resumo ? undefined : "crm-content"}>
			<p role="status" className="sr-only">
				Carregando solicitações…
			</p>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">{resumo ? "ESPAÇO DE TRABALHO" : "COLABORAÇÃO DA EQUIPE"}</p>
					<h1>{titulo}</h1>
				</div>
			</div>
			<div className="crm-esqueleto-pagina" aria-hidden="true" inert>
				{resumo ?
					<div className="crm-management-grid">
						{CARTOES.slice(0, 2).map((cartao) => (
							<div key={cartao} className="crm-sheet crm-management-card">
								<span className="crm-esqueleto h-10 w-10" />
								<span className="crm-esqueleto crm-esqueleto-texto w-48" />
							</div>
						))}
					</div>
				:	<div className="crm-requests">
						{CARTOES.map((cartao) => (
							<div key={cartao} className="crm-request">
								<div className="crm-request-heading">
									<div>
										<span className="crm-esqueleto crm-esqueleto-texto w-24" />
										<span className="crm-esqueleto crm-esqueleto-texto w-64" />
									</div>
								</div>
								<div className="crm-review-actions">
									<span className="crm-esqueleto h-10 w-full" />
								</div>
							</div>
						))}
					</div>
				}
			</div>
		</main>
	);
}
