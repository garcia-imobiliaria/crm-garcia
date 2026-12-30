import type { PropertyAccesses } from "@crm/shared";

const PERIODOS = [
	["Total", "total"],
	["Últimos 30 dias", "ultimos_30_dias"],
] as const;

const numero = (valor: number) => valor.toLocaleString("pt-BR");

/**
 * How many times the property's page on the site was opened and its contact buttons tapped.
 *
 * @param props - Component props.
 * @param props.acessos - Counts of the property; absent while the file is loading.
 *
 * @returns The rendered element.
 */
export default function AcessosImovel({ acessos }: { acessos?: PropertyAccesses }) {
	if (!acessos?.desde)
		return <p className="crm-muted">A contagem começa na primeira visita a um imóvel do site.</p>;
	return (
		<>
			<div className="crm-channel-metrics">
				{PERIODOS.map(([rotulo, periodo]) => (
					<div key={periodo} role="group" aria-label={rotulo}>
						<h4 aria-hidden="true">{rotulo}</h4>
						<p>
							Visualizações <strong>{numero(acessos.visualizacoes[periodo])}</strong>
						</p>
						<p>
							Cliques de contato <strong>{numero(acessos.contatos[periodo])}</strong>
						</p>
					</div>
				))}
			</div>
			<p className="crm-muted">Contando desde {acessos.desde.split("-").reverse().join("/")}.</p>
		</>
	);
}
