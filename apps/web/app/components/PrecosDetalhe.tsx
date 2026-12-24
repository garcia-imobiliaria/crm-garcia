import { areaReferencia } from "@/lib/apresentacao-imovel";
import { anunciosComparaveis } from "@/lib/contagem";

import type { Imovel } from "@/lib/tipos";

import type { ComparacaoMercado, ImovelCompleto } from "./tipos";

const moeda = (valor: unknown) =>
	Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Prices of a property per modality, with the price per m² and the market comparison.
 *
 * @param props - Component props.
 * @param props.imovel - Property with its market comparisons.
 *
 * @returns The rendered element.
 */
export default function PrecosDetalhe({
	imovel: imovel,
}: {
	imovel: Imovel & Partial<Pick<ImovelCompleto, "comparacoes" | "valor_referencia_venda">>;
}) {
	const valores: Record<string, unknown> = imovel;
	const area = areaReferencia(imovel) ?? 0;
	return (
		<section className="crm-sheet">
			<h2>Preços e encargos</h2>
			<div className="crm-pricing-cards">
				{imovel.finalidade?.split("_").map((finalidade) => {
					const comparacao: Partial<ComparacaoMercado> = imovel.comparacoes?.[finalidade] ?? {},
						valor = valores[`valor_${finalidade}`],
						referencia =
							finalidade === "venda" && Number(imovel.valor_referencia_venda) > 0 ?
								imovel.valor_referencia_venda
							:	valor;
					return (
						<article key={finalidade}>
							<h3>
								{finalidade === "venda" ?
									"Venda"
								: finalidade === "aluguel" ?
									"Locação"
								:	"Temporada"}
							</h3>
							<div className="crm-price-line">
								<strong className="crm-price-headline">
									{Number(valor) > 0 ? moeda(valor) : "Não informado"}
									{finalidade === "aluguel" && <small>/mês</small>}
									{finalidade === "temporada" && <small>/diária</small>}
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
									).map(([campo, rotulo]) => (
										<div key={campo}>
											<dt>
												m² {rotulo}
												<small>{anunciosComparaveis(comparacao[`amostra_${campo}`])}</small>
											</dt>
											<dd>
												{Number(comparacao[campo]) > 0 ? moeda(comparacao[campo]) : "Sem amostra"}
											</dd>
										</div>
									))}
								</dl>
							</div>
							{finalidade === "venda" && imovel.valor_referencia_venda && (
								<small>
									m² calculado pelo valor de venda registrado:{" "}
									{moeda(imovel.valor_referencia_venda)}.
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
					["Edifício", imovel.nome_condominio],
					["Apartamento", imovel.numero_apartamento],
					["Andar", imovel.andar],
					["Condomínio", imovel.valor_condominio == null ? null : moeda(imovel.valor_condominio)],
					["IPTU anual", imovel.valor_iptu == null ? null : moeda(imovel.valor_iptu)],
					[
						"Taxas extras",
						imovel.dados_complementares?.taxas_extras == null ?
							null
						:	moeda(imovel.dados_complementares.taxas_extras),
					],
				].map(([rotulo, valor]) => (
					<div key={rotulo}>
						<dt>{rotulo}</dt>
						<dd className={String(valor).startsWith("R$") ? "crm-valor" : undefined}>
							{valor ?? "Não informado"}
						</dd>
					</div>
				))}
			</dl>
		</section>
	);
}
