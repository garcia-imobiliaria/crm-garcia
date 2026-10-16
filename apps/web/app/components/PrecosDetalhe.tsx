import { areaReferencia } from "@/lib/apresentacao-imovel";

import type { Imovel } from "@/lib/tipos";

import type { ComparacaoMercado, ImovelCompleto } from "./tipos";

const moeda = (n: unknown) =>
	Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Prices of a property per modality, with the price per m² and the market comparison.
 *
 * @param props - Component props.
 * @param props.imovel - Property with its market comparisons.
 *
 * @returns The rendered element.
 */
export default function PrecosDetalhe({
	imovel: i,
}: {
	imovel: Imovel & Partial<Pick<ImovelCompleto, "comparacoes" | "valor_referencia_venda">>;
}) {
	const valores: Record<string, unknown> = i;
	const area = areaReferencia(i) ?? 0;
	return (
		<section className="crm-sheet">
			<h2>Preços e encargos</h2>
			<div className="crm-pricing-cards">
				{i.finalidade?.split("_").map((f) => {
					const c: Partial<ComparacaoMercado> = i.comparacoes?.[f] ?? {},
						valor = valores[`valor_${f}`],
						referencia =
							f === "venda" && Number(i.valor_referencia_venda) > 0 ?
								i.valor_referencia_venda
							:	valor;
					return (
						<article key={f}>
							<h3>
								{f === "venda" ?
									"Venda"
								: f === "aluguel" ?
									"Locação"
								:	"Temporada"}
							</h3>
							<div className="crm-price-line">
								<strong className="crm-price-headline">
									{Number(valor) > 0 ? moeda(valor) : "Não informado"}
									{f === "aluguel" && <small>/mês</small>}
									{f === "temporada" && <small>/diária</small>}
								</strong>
								<dl>
									<div>
										<dt>m² imóvel</dt>
										<dd>
											{area > 0 && Number(referencia) > 0 ?
												moeda(Number(referencia) / area)
											:	"Não informado"}
										</dd>
									</div>
									{(
										[
											["bairro", "Bairro"],
											["cidade", "Cidade"],
										] as const
									).map(([k, n]) => (
										<div key={k}>
											<dt>
												m² {n}
												<small>{c[`amostra_${k}`] ?? 0} anúncios comparáveis</small>
											</dt>
											<dd>{Number(c[k]) > 0 ? moeda(c[k]) : "Sem amostra"}</dd>
										</div>
									))}
								</dl>
							</div>
							{f === "venda" && i.valor_referencia_venda && (
								<small>
									m² calculado pelo valor de venda registrado: {moeda(i.valor_referencia_venda)}.
								</small>
							)}
						</article>
					);
				})}
			</div>
			<p className="crm-muted">
				Referências usam o valor efetivo de venda quando registrado; nos demais casos, o preço
				anunciado.
			</p>
			<dl className="crm-unit-info">
				{[
					["Edifício", i.nome_condominio],
					["Apartamento", i.numero_apartamento],
					["Andar", i.andar],
					["Condomínio", i.valor_condominio == null ? null : moeda(i.valor_condominio)],
					["IPTU anual", i.valor_iptu == null ? null : moeda(i.valor_iptu)],
					[
						"Taxas extras",
						i.dados_complementares?.taxas_extras == null ?
							null
						:	moeda(i.dados_complementares.taxas_extras),
					],
				].map(([n, v]) => (
					<div key={n}>
						<dt>{n}</dt>
						<dd>{v ?? "Não informado"}</dd>
					</div>
				))}
			</dl>
		</section>
	);
}
