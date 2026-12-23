"use client";

import type { CaracteristicaCatalogo, CatalogoCaracteristicas } from "./tipos";

/** Parte dos dados do formulário usada na validação e na seleção de características. */
export interface DadosCaracteristicas {
	tipo_imovel: string;
	caracteristicas: string[];
	nome_condominio: string;
	mobiliado: boolean;
	aceita_pet: boolean;
	dados_complementares: { uso?: string };
}

export const CATEGORIAS_CARACTERISTICAS: Record<string, string> = {
	imovel: "Características do imóvel",
	condominio: "Área Comum",
	gerais: "Informações gerais",
};

function motivoIncompatibilidade(
	item: CaracteristicaCatalogo,
	dados: DadosCaracteristicas,
	catalogo: CatalogoCaracteristicas,
) {
	if (
		item.categoria === "condominio" &&
		!/apart|flat|kitnet|cobertura|condom|sala|loja|comercial/i.test(dados.tipo_imovel)
	)
		return "Esta área comum não se aplica ao tipo selecionado.";
	const normal = String(dados.tipo_imovel || "").replaceAll("_", " ");
	const grupo =
		catalogo.tipos.find((tipo) => tipo.valor === dados.tipo_imovel)?.grupo ||
		(/terreno|lote/.test(normal) ? "terreno"
		: /comercial|galpao|loja/.test(normal) ? "comercial"
		: normal.includes("rural") ? "rural"
		: "residencial");
	const uso = dados.dados_complementares.uso;
	const grupos =
		["terreno", "rural"].includes(grupo) ? [grupo]
		: uso === "residencial_comercial" ? ["residencial", "comercial"]
		: uso ? [uso]
		: [grupo];
	if (
		grupo &&
		item.grupos_tipo.length &&
		!grupos.some((grupoItem) => item.grupos_tipo.includes(grupoItem))
	)
		return "Revise o tipo do imóvel ou desmarque esta característica.";
	return "";
}

/**
 * Selected features that do not fit the property's type, condominium or use.
 *
 * @param catalogo - Feature catalog with the type groups.
 * @param dados - Form fields that decide compatibility.
 *
 * @returns The incompatible selected features; empty when all fit.
 */
export function incompatibilidadesCaracteristicas(
	catalogo: CatalogoCaracteristicas,
	dados: DadosCaracteristicas,
) {
	return catalogo.dados.filter(
		(caracteristica) =>
			dados.caracteristicas.includes(caracteristica.codigo) &&
			motivoIncompatibilidade(caracteristica, dados, catalogo),
	);
}

/**
 * Feature checkboxes of the property form, grouped by category, with incompatible choices flagged.
 *
 * @param props - Component props.
 * @param props.catalogo - Feature catalog with the type groups.
 * @param props.dados - Current form fields.
 * @param props.atualizarCampo - Sets a form field by name.
 *
 * @returns The rendered element.
 */
export default function CaracteristicasCampos({
	catalogo,
	dados,
	atualizarCampo,
}: {
	catalogo: CatalogoCaracteristicas;
	dados: DadosCaracteristicas;
	atualizarCampo: (campo: string, valor: unknown) => void;
}) {
	const incompatibilidades = incompatibilidadesCaracteristicas(catalogo, dados);
	function alternar(codigo: string) {
		atualizarCampo(
			"caracteristicas",
			dados.caracteristicas.includes(codigo) ?
				dados.caracteristicas.filter((selecionado) => selecionado !== codigo)
			:	[...dados.caracteristicas, codigo],
		);
	}
	return (
		<section className="border-t mt-6 pt-5 mb-6" aria-labelledby="caracteristicas-titulo">
			<h2 id="caracteristicas-titulo" className="text-lg font-semibold mb-2">
				Atributos do imóvel
			</h2>
			<input
				className="crm-enterprise"
				aria-label="Nome do empreendimento"
				placeholder="Nome do empreendimento / edifício / terreno"
				value={dados.nome_condominio}
				maxLength={150}
				onChange={(evento) => atualizarCampo("nome_condominio", evento.target.value)}
			/>
			{incompatibilidades.length > 0 && (
				<div
					role="alert"
					className="bg-(--fundo-fffbeb) text-(--texto-461901) border border-(--borda-fed341) rounded p-3 mb-4"
				>
					<p className="font-semibold">Revise as características antes de salvar</p>
					<p className="text-sm">
						As seleções abaixo foram mantidas:{" "}
						{incompatibilidades.map((item) => item.nome).join(", ")}. Desmarque as que não se
						aplicam ou restaure o tipo/vínculo anterior.
					</p>
				</div>
			)}
			{Object.entries(CATEGORIAS_CARACTERISTICAS).map(([categoria, titulo]) => {
				const visiveis = catalogo.dados.filter(
					(caracteristica) =>
						caracteristica.categoria === categoria &&
						(dados.caracteristicas.includes(caracteristica.codigo) ||
							(caracteristica.ativo && !motivoIncompatibilidade(caracteristica, dados, catalogo))),
				);
				const grupos = [...new Set(visiveis.map((caracteristica) => caracteristica.grupo))];
				return (
					<details key={categoria} className="border rounded p-4 mb-4">
						<summary className="font-semibold cursor-pointer">{titulo}</summary>
						{grupos.map((grupo) => (
							<div key={grupo} className="mb-3 last:mb-0">
								<p className="text-xs uppercase tracking-wide text-(--texto-6a7282) mb-2">
									{grupo}
								</p>
								<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
									{visiveis
										.filter((caracteristica) => caracteristica.grupo === grupo)
										.map((caracteristica) => {
											const motivo = motivoIncompatibilidade(caracteristica, dados, catalogo);
											return (
												<label
													key={caracteristica.codigo}
													className={`flex items-start gap-2 text-sm rounded p-2 ${motivo ? "bg-(--fundo-fffbeb) text-(--texto-461901)" : "hover:bg-(--fundo-f9fafb)"}`}
												>
													<input
														type="checkbox"
														checked={dados.caracteristicas.includes(caracteristica.codigo)}
														onChange={() => alternar(caracteristica.codigo)}
														aria-describedby={motivo ? `aviso-${caracteristica.codigo}` : undefined}
														className="mt-1 h-4 w-4 shrink-0"
													/>
													<span>
														{caracteristica.nome}
														{!caracteristica.ativo && (
															<span className="block text-xs">
																Fora do catálogo atual; seleção preservada.
															</span>
														)}
														{motivo && (
															<span
																id={`aviso-${caracteristica.codigo}`}
																className="block text-xs mt-1"
															>
																{motivo}
															</span>
														)}
													</span>
												</label>
											);
										})}
								</div>
							</div>
						))}
						{categoria === "gerais" && (
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t pt-3 mt-3">
								<label className="flex gap-2 items-center text-sm p-2">
									<input
										type="checkbox"
										checked={dados.mobiliado}
										onChange={(evento) => atualizarCampo("mobiliado", evento.target.checked)}
										className="h-4 w-4"
									/>
									Mobiliado
								</label>
								<label className="flex gap-2 items-center text-sm p-2">
									<input
										type="checkbox"
										checked={dados.aceita_pet}
										onChange={(evento) => atualizarCampo("aceita_pet", evento.target.checked)}
										className="h-4 w-4"
									/>
									Permitido animal
								</label>
							</div>
						)}
					</details>
				);
			})}
			{!catalogo.dados.length && (
				<p role="status" className="text-(--texto-4a5565)">
					Nenhuma característica disponível no catálogo.
				</p>
			)}
		</section>
	);
}
