const CARTOES = ["primeiro", "segundo", "terceiro"];

/**
 * Loading state of the property edit pages, instead of leaving the property on screen. The same
 * route edits the whole record or only the inspection rooms, so the title is an outline too. It is
 * prefetched before the role is checked and shows nothing about the property or the user.
 *
 * @returns The outline of the form.
 */
export default function CarregandoEdicao() {
	return (
		<main className="min-h-screen bg-(--fundo-f9fafb) p-4 sm:p-8">
			<p role="status" className="sr-only">
				Carregando o cadastro…
			</p>
			<div className="crm-esqueleto-pagina" aria-hidden="true" inert>
				<span className="crm-esqueleto crm-esqueleto-texto w-40" />
				<h1 className="text-2xl font-bold mt-2 mb-6">
					<span className="crm-esqueleto crm-esqueleto-texto w-56" />
				</h1>
				<div className="crm-property-form">
					{CARTOES.map((cartao) => (
						<section key={cartao} className="crm-form-card">
							<header>
								<h2>
									<span className="crm-esqueleto crm-esqueleto-texto w-48" />
								</h2>
							</header>
							<span className="crm-esqueleto h-40" />
						</section>
					))}
				</div>
			</div>
		</main>
	);
}
