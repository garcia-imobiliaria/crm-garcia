import type { Imovel } from "@/lib/tipos";

const CATEGORIAS = { imovel: "Do imóvel", condominio: "Área Comum", gerais: "Informações gerais" };

/**
 * Features of a property file by category, plus sun orientation, nearby places, furniture and pets.
 *
 * @param props - Component props.
 * @param props.imovel - Property being shown.
 *
 * @returns The rendered element.
 */
export default function CaracteristicasDetalhe({ imovel }: { imovel: Imovel }) {
	const caracteristicas = imovel.caracteristicas_detalhes ?? [];
	return (
		<section className="mt-6 border-t pt-5" aria-label="Características adicionais">
			{!caracteristicas.length && (
				<p className="text-sm text-(--texto-6a7282) mt-3">
					Nenhuma característica adicional cadastrada.
				</p>
			)}
			{Object.entries(CATEGORIAS).map(([categoria, titulo]) => {
				const itens = caracteristicas.filter(
					(caracteristica) => caracteristica.categoria === categoria,
				);
				if (!itens.length) return null;
				return (
					<div key={categoria} className="mt-4">
						<h3 className="text-sm font-medium mb-2">{titulo}</h3>
						<ul className="flex flex-wrap gap-2">
							{itens.map((caracteristica) => (
								<li key={caracteristica.codigo} className="crm-room-chip">
									{caracteristica.nome}
								</li>
							))}
						</ul>
					</div>
				);
			})}
			{imovel.dados_complementares?.orientacao_solar && (
				<p className="crm-solar">☀ Face {imovel.dados_complementares.orientacao_solar}</p>
			)}
			{!!imovel.dados_complementares?.proximidades?.length && (
				<div className="crm-proximity-detail">
					<h3>Próximo a</h3>
					<ul>
						{imovel.dados_complementares.proximidades.map((proximidade) => (
							<li key={proximidade}>⌖ {proximidade}</li>
						))}
					</ul>
				</div>
			)}
			{(imovel.mobiliado || imovel.aceita_pet) && (
				<ul className="flex gap-3 text-sm text-(--texto-364153) mt-4">
					{imovel.mobiliado && <li className="crm-room-chip">Mobiliado</li>}
					{imovel.aceita_pet && <li className="crm-room-chip">Permitido animal</li>}
				</ul>
			)}
		</section>
	);
}
