import type { AgreementKind } from "@crm/shared";

const CARTOES = ["primeiro", "segundo", "terceiro", "quarto"];
const BLOCOS = ["valores", "vigencia", "partes"];

/**
 * Outline of the contracts of a modality (month and order fields, list and selected contract) shown
 * until they arrive. It uses the same elements and classes as `ContratosPainel`, inert, so nothing
 * moves when the contracts replace it. Screen readers get just the status text.
 *
 * @param props - Component props.
 * @param props.modalidade - Modality being listed; rentals also have a switch and monthly totals.
 * @param props.comContrato - Whether the address asks for a contract, to outline its details.
 *
 * @returns The rendered element.
 */
export default function EsqueletoContratos({
	modalidade,
	comContrato,
}: {
	modalidade: AgreementKind;
	comContrato: boolean;
}) {
	return (
		<>
			<p role="status" className="sr-only">
				Carregando contratos…
			</p>
			<div className="crm-esqueleto-pagina" aria-hidden="true" inert>
				<div className="crm-agreements-toolbar">
					<label>
						Mês de referência <input type="month" />
					</label>
					<label>
						Ordenar por{" "}
						<select>
							<option>Término mais próximo</option>
						</select>
					</label>
					{modalidade === "locacao" && (
						<label className="crm-private-switch">
							<input type="checkbox" /> Visualizar fora do mês
						</label>
					)}
				</div>
				<div className="crm-agreements-split">
					<aside className="crm-agreements-list">
						<div className="crm-agreements-items">
							{CARTOES.map((cartao) => (
								<div key={cartao} className="crm-agreement-card">
									<span className="crm-agreement-thumb">
										<span className="crm-agreement-no-photo crm-esqueleto" />
										<small>
											<span className="crm-esqueleto crm-esqueleto-texto w-4/5" />
											<span className="crm-esqueleto crm-esqueleto-texto w-3/5" />
										</small>
									</span>
									<span className="crm-agreement-summary">
										<strong>
											<span className="crm-esqueleto crm-esqueleto-texto" />
											<span className="crm-esqueleto crm-esqueleto-texto w-4/5" />
										</strong>
										<span>
											<span className="crm-esqueleto crm-esqueleto-texto w-3/5" />
										</span>
										<b>
											<span className="crm-esqueleto crm-esqueleto-texto w-24" />
										</b>
										<small>
											<span className="crm-esqueleto crm-esqueleto-texto w-2/5" />
										</small>
									</span>
								</div>
							))}
						</div>
						{modalidade === "locacao" && (
							<footer className="crm-agreement-totals">
								<span>
									<span className="crm-esqueleto crm-esqueleto-texto ml-auto w-48" />
								</span>
								<strong className="crm-agreement-rent-total">
									<span className="crm-esqueleto crm-esqueleto-texto w-28" />
								</strong>
								<span>
									<span className="crm-esqueleto crm-esqueleto-texto ml-auto w-32" />
								</span>
								<span>
									<span className="crm-esqueleto crm-esqueleto-texto ml-auto w-24" />
								</span>
								<strong>
									<span className="crm-esqueleto crm-esqueleto-texto ml-auto w-24" />
								</strong>
							</footer>
						)}
					</aside>
					<div className="crm-agreement-detail">
						{comContrato ?
							<>
								<div className="crm-esqueleto h-40" />
								{BLOCOS.map((bloco) => (
									<section key={bloco} className="crm-sheet">
										<h2>
											<span className="crm-esqueleto crm-esqueleto-texto w-40" />
										</h2>
										<span className="crm-esqueleto h-12" />
									</section>
								))}
							</>
						:	<p className="crm-empty">Nenhum contrato selecionado</p>}
					</div>
				</div>
			</div>
		</>
	);
}
