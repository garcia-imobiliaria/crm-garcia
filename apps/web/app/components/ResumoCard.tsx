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
	const s = (estado ? estados[estado] : undefined) ?? [estado ?? "", estado ?? ""];
	return (
		<div className="crm-card-tags">
			{[
				[estado, ...s],
				...finalidadesDoImovel(imovel.finalidade).map((f) => [
					f.codigo,
					{ venda: "Vnd", aluguel: "Alg.", temporada: "T" }[f.codigo],
					f.nome,
				]),
			].map(([c, curto, nome]) => (
				<span
					key={c}
					className={`crm-mini-tag tag-${c}`}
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
	return finalidadesDoImovel(imovel.finalidade).map((f) => (
		<p
			key={f.codigo}
			title={f.nome}
			aria-label={`${f.nome}: ${valores[f.campo] ? Number(valores[f.campo]).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "Valor não informado"}`}
			className={`crm-card-price price-${f.codigo}`}
		>
			{valores[f.campo] ?
				Number(valores[f.campo]).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
			:	"Sob consulta"}
			{f.codigo === "aluguel" && <small> / mês</small>}
			{f.codigo === "temporada" && <small> / diária</small>}
		</p>
	));
}
