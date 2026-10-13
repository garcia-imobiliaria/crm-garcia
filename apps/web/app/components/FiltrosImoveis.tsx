import Link from "next/link";
import type { CatalogoCaracteristicas } from "./tipos";
import { FAIXAS, MINIMOS, BOOLEANOS, ROTULOS, STATUS, urlFiltros } from "@/lib/filtros-imoveis";

const rotulosStatus: Record<string, string> = STATUS;
const input = "mt-1 w-full min-w-0 border rounded p-2 bg-white";

/**
 * Active filter chips with links that remove each filter.
 *
 * @param props - Component props.
 * @param props.filtros - Current filters.
 * @param props.catalogo - Feature catalog, for feature names.
 * @param props.publico - Whether it renders on the public showcase.
 * @param props.base - Path the links point to.
 *
 * @returns The rendered element.
 */
export default function FiltrosImoveis({
	filtros,
	catalogo,
	publico = false,
	base = "/",
}: {
	filtros: URLSearchParams;
	catalogo: CatalogoCaracteristicas;
	publico?: boolean;
	base?: string;
}) {
	const selecionadas = filtros.getAll("caracteristicas");
	const principais = [
		"busca",
		"cidade",
		"bairro",
		"estado",
		"tipo_imovel",
		"status",
		"finalidade",
		"page",
	];
	const avancados = [...filtros.keys()].some((c) => !principais.includes(c));
	const ativos = [...filtros.entries()].filter(([c]) => c !== "page");
	if (!publico && !filtros.has("status")) ativos.unshift(["status", "disponivel"]);
	const nomeValor = (chave: string, valor: string) =>
		chave === "caracteristicas"
			? catalogo.dados.find((c) => c.codigo === valor)?.nome || valor
			: chave === "status"
				? rotulosStatus[valor] || valor
				: valor === "true"
					? "Sim"
					: valor === "false"
						? "Não"
						: chave === "localizacao"
							? valor === "com"
								? "Com coordenadas"
								: "Sem coordenadas"
							: valor.replaceAll("_", " + ");
	return (
		<section aria-label="Filtros de imóveis" className="mb-6">
			<form
				key={filtros.toString()}
				action={base}
				method="GET"
				className="bg-white p-4 rounded shadow-sm"
			>
				<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
					{["busca", "cidade", "bairro", "estado"].map((c) => (
						<label key={c} className="text-sm">
							{ROTULOS[c]}
							<input
								name={c}
								defaultValue={filtros.get(c) || ""}
								maxLength={c === "estado" ? 2 : 200}
								placeholder={c === "busca" ? "Título, código ou bairro" : undefined}
								className={input}
							/>
						</label>
					))}
					<label className="text-sm">
						Tipo
						<select
							name="tipo_imovel"
							defaultValue={filtros.get("tipo_imovel") || ""}
							className={input}
						>
							<option value="">Todos</option>
							{catalogo.tipos.map((t) => (
								<option key={t.valor} value={t.valor}>
									{t.valor.replaceAll("_", " ")}
								</option>
							))}
						</select>
					</label>
					{!publico && (
						<label className="text-sm">
							Status
							<select
								name="status"
								defaultValue={filtros.get("status") || "disponivel"}
								className={input}
							>
								{Object.entries(STATUS).map(([c, n]) => (
									<option key={c} value={c}>
										{n}
									</option>
								))}
							</select>
						</label>
					)}
					<label className="text-sm">
						Finalidade
						<select
							name="finalidade"
							defaultValue={filtros.get("finalidade") || ""}
							className={input}
						>
							<option value="">Todos</option>
							<option value="venda">Venda</option>
							<option value="aluguel">Aluguel</option>
							<option value="temporada">Temporada</option>
							{filtros.get("finalidade")?.includes("_") && (
								<option value={filtros.get("finalidade") ?? ""}>
									Combinação: {filtros.get("finalidade")?.replaceAll("_", " + ")}
								</option>
							)}
						</select>
					</label>
				</div>
				<details open={avancados} className="mt-4 border-t pt-3">
					<summary className="cursor-pointer font-medium py-2">Filtros avançados</summary>
					<p className="text-sm text-gray-600 my-3">
						Os critérios são combinados. Faixas de preço consideram somente a finalidade
						correspondente{publico ? " e valores publicados" : ""}.
					</p>
					<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
						{FAIXAS.map(([campo, nome]) => (
							<fieldset key={campo} className="min-w-0">
								<legend className="text-sm font-medium">{nome}</legend>
								<div className="grid grid-cols-2 gap-2">
									{["min", "max"].map((limite) => (
										<label key={limite} className="text-xs">
											{limite === "min" ? "Mínimo" : "Máximo"}
											<input
												aria-label={`${nome} ${limite === "min" ? "mínimo" : "máximo"}`}
												name={`${campo}_${limite}`}
												type="number"
												min="0"
												step="0.01"
												max={campo.startsWith("valor") ? "999999999999.99" : "99999999.99"}
												defaultValue={filtros.get(`${campo}_${limite}`) || ""}
												className={input}
											/>
										</label>
									))}
								</div>
							</fieldset>
						))}
						{MINIMOS.map(([c, n]) => (
							<label key={c} className="text-sm">
								{n} (mínimo)
								<input
									type="number"
									name={`${c}_min`}
									min="0"
									max="32767"
									step="1"
									defaultValue={filtros.get(`${c}_min`) || ""}
									className={input}
								/>
							</label>
						))}
						{BOOLEANOS.map(([c, n]) => (
							<label key={c} className="text-sm">
								{n}
								<select name={c} defaultValue={filtros.get(c) || ""} className={input}>
									<option value="">Todos</option>
									<option value="true">Sim</option>
									<option value="false">Não</option>
								</select>
							</label>
						))}
						{!publico && (
							<label className="text-sm">
								Coordenadas
								<select
									name="localizacao"
									defaultValue={filtros.get("localizacao") || ""}
									className={input}
								>
									<option value="">Todos</option>
									<option value="com">Com coordenadas</option>
									<option value="sem">Sem coordenadas</option>
								</select>
							</label>
						)}
					</div>
					<fieldset className="mt-4">
						<legend className="font-medium">
							Características — deve ter todas as selecionadas
						</legend>
						{Object.entries({
							imovel: "Do imóvel",
							condominio: "Do condomínio",
							gerais: "Informações gerais",
						}).map(([categoria, nome]) => (
							<div key={categoria} className="mt-3">
								<p className="text-sm font-medium">{nome}</p>
								<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-2">
									{catalogo.dados
										.filter(
											(c) =>
												c.categoria === categoria && (c.ativo || selecionadas.includes(c.codigo)),
										)
										.map((c) => (
											<label key={c.codigo} className="flex items-center gap-2 text-sm py-1">
												<input
													type="checkbox"
													name="caracteristicas"
													value={c.codigo}
													defaultChecked={selecionadas.includes(c.codigo)}
													className="h-4 w-4"
												/>
												{c.nome}
											</label>
										))}
								</div>
							</div>
						))}
					</fieldset>
				</details>
				<div className="flex flex-wrap items-center gap-4 mt-4">
					<button className="bg-blue-700 text-white rounded px-4 py-2">Aplicar filtros</button>
					<Link href={base} className="underline text-sm">
						Limpar filtros
					</Link>
				</div>
			</form>
			{!!ativos.length && (
				<div aria-label="Filtros ativos" className="flex flex-wrap gap-2 mt-3">
					{ativos.map(([c, v], indice) => (
						<Link
							key={`${c}-${v}-${indice}`}
							aria-label={`Remover ${ROTULOS[c] || "característica"}: ${nomeValor(c, v)}`}
							className="bg-blue-50 text-blue-900 border border-blue-200 rounded-full px-3 py-1 text-sm"
							href={urlFiltros(
								filtros,
								{
									[c]:
										c === "caracteristicas"
											? selecionadas.filter((x) => x !== v)
											: c === "status"
												? "todos"
												: null,
								},
								base,
							)}
						>
							{ROTULOS[c] || "Característica"}: {nomeValor(c, v)} ×
						</Link>
					))}
				</div>
			)}
		</section>
	);
}
