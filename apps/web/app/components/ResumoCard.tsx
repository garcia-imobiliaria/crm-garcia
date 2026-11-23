import { finalidadesDoImovel } from "@/lib/finalidades";

import type { Imovel } from "@/lib/tipos";

const estados: Record<string, [string, string]> = {
	disponivel: ["Disp.", "Disponível"],
	reservado: ["Neg.", "Em negociação"],
	vendido: ["Vend.", "Vendido"],
	alugado: ["Alug.", "Alugado"],
	inativo: ["Inat.", "Inativo"],
};

/**
 * Status tag of a catalog card.
 *
 * @param props - Component props.
 * @param props.imovel - Property of the card.
 *
 * @returns The rendered element.
 */
export function TagsImovel({ imovel }: { imovel: Imovel }) {
	const estado = imovel.ativo === false ? "inativo" : imovel.status;
	const rotulos = (estado ? estados[estado] : undefined) ?? [estado ?? "", estado ?? ""];
	return (
		<div className="crm-card-tags">
			{[
				[estado, ...rotulos],
				...finalidadesDoImovel(imovel.finalidade).map((finalidade) => [
					finalidade.codigo,
					{ venda: "Vnd", aluguel: "Alg.", temporada: "T" }[finalidade.codigo],
					finalidade.nome,
				]),
			].map(([classe, curto, nome]) => (
				<span
					key={classe}
					className={`crm-mini-tag tag-${classe}`}
					tabIndex={0}
					aria-label={nome}
					title={nome}
				>
					<span className="tag-short" aria-hidden="true">
						{curto}
					</span>
					<span className="tag-full" aria-hidden="true">
						{nome}
					</span>
				</span>
			))}
		</div>
	);
}

/**
 * Prices of a catalog card, one per active modality.
 *
 * @param props - Component props.
 * @param props.imovel - Property of the card.
 *
 * @returns One price line per active modality.
 */
export function PrecosCard({ imovel }: { imovel: Imovel }) {
	const valores: Record<string, unknown> = imovel;
	return finalidadesDoImovel(imovel.finalidade).map((finalidade) => (
		<p
			key={finalidade.codigo}
			title={finalidade.nome}
			aria-label={`${finalidade.nome}: ${valores[finalidade.campo] ? Number(valores[finalidade.campo]).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "Valor não informado"}`}
			className={`crm-card-price price-${finalidade.codigo}`}
		>
			{valores[finalidade.campo] ?
				Number(valores[finalidade.campo]).toLocaleString("pt-BR", {
					style: "currency",
					currency: "BRL",
				})
			:	"Sob consulta"}
			{finalidade.codigo === "aluguel" && <small> / mês</small>}
			{finalidade.codigo === "temporada" && <small> / diária</small>}
		</p>
	));
}
