/** Pure inventory rules shared by the visit form and its editor. */
export interface CaracteristicaVistoria {
	codigo: string;
	nome: string;
	categoria: string;
	grupo?: string | null;
}

/** Room counts and selected property features. */
export interface InventarioVistoria {
	quartos?: number | null;
	suites?: number | null;
	banheiros?: number | null;
	vagas_garagem?: number | null;
	tipo_imovel?: string | null;
	dados_complementares?: Record<string, unknown> | null;
	caracteristicas: CaracteristicaVistoria[];
}

/** Stable room identity, display name and base checklist family. */
export interface AmbienteInventario {
	id: string;
	nome: string;
	tipo: string;
	grupo: string;
}
const normal = (texto: string) =>
	texto
		.normalize("NFD")
		.replaceAll(/[\u0300-\u036f]/g, "")
		.toLowerCase();

/**
 * Excludes building infrastructure regardless of the imported category.
 *
 * @param caracteristica - Catalog feature.
 *
 * @returns Whether the feature belongs to the private unit.
 */
export function caracteristicaDaVistoria(caracteristica: CaracteristicaVistoria): boolean {
	return !/condominio|infraestrutura|areas? comu(?:m|ns)/.test(
		normal(`${caracteristica.categoria} ${caracteristica.grupo ?? ""}`),
	);
}

/**
 * Identifies kitchen equipment.
 *
 * @param caracteristica - Catalog feature.
 *
 * @returns Whether allocation is restricted to kitchens.
 */
export function itemDaCozinha(caracteristica: CaracteristicaVistoria): boolean {
	return /micro.?ondas|geladeira|refrigerador|frigobar|air.?fryer|fogao|forno|cooktop|liquidificador|sanduicheira|lava.?loucas|maquina de lavar|cafeteira|coifa|exaustor|filtro de agua|armarios? (na |da )?cozinha/.test(
		normal(`${caracteristica.codigo.replaceAll("_", " ")} ${caracteristica.nome}`),
	);
}

/**
 * Identifies imported furnished flags without depending on an Imobzi code.
 *
 * @param caracteristica - Catalog feature.
 *
 * @returns Whether the feature is a furnished status flag.
 */
export function marcaDeMobilia(caracteristica: CaracteristicaVistoria): boolean {
	return (
		caracteristicaDaVistoria(caracteristica) &&
		/^(?:(?:semi[ -]?)?mobiliad[oa]|quarto mobiliado)$/.test(normal(caracteristica.nome).trim())
	);
}

/**
 * Recognizes imported furnished status as well as the canonical property field.
 *
 * @param imovel - Property status and selected features.
 * @param imovel.mobiliado - Canonical status.
 * @param imovel.caracteristicas - Selected catalog features.
 *
 * @returns Whether furniture belongs in its inspection inventory.
 */
export function mobiliadoNaVistoria(imovel: {
	mobiliado?: boolean | null;
	caracteristicas: CaracteristicaVistoria[];
}): boolean {
	return imovel.mobiliado === true || imovel.caracteristicas.some(marcaDeMobilia);
}

export const aliasesVistoria: Record<string, string[]> = {
	salas: ["sala_estar", "sala_tv", "sala_tv_integrada"],
	cozinhas: ["cozinha", "cozinha_integrada_area_servico"],
	varandas: ["varanda", "varanda_gourmet"],
	terracos: ["terraco"],
	areas_servico: ["area_servico"],
	dependencias: ["dependencia"],
	quintais: ["quintal"],
	lavabos: ["lavabo"],
};

/**
 * Stable room identifiers survive renaming and changing the number of siblings.
 *
 * @param imovel - Current property inventory.
 *
 * @returns Rooms in inspection order.
 */
export function ambientesDaVistoria(imovel: InventarioVistoria): AmbienteInventario[] {
	const dados = imovel.dados_complementares ?? {},
		fs = imovel.caracteristicas.filter(caracteristicaDaVistoria);
	const count = (campo: string) =>
		Math.max(
			0,
			Math.min(
				50,
				Number(
					dados[campo] ??
						((
							fs.some((caracteristica) =>
								aliasesVistoria[campo]?.includes(caracteristica.codigo),
							) ||
							(campo === "cozinhas" && fs.some(itemDaCozinha))
						) ?
							1
						:	0),
				) || 0,
			),
		);
	const rooms: AmbienteInventario[] = [];
	const add = (id: string, nome: string, tipo: string, grupo = nome) =>
		rooms.push({ id, nome, tipo, grupo });
	const comercial =
		normal(typeof dados.uso === "string" ? dados.uso : "").includes("comercial") ||
		normal(imovel.tipo_imovel ?? "") === "loja";
	const labels: Record<string, string> = {
		salas: comercial ? "Sala comercial" : "Sala",
		cozinhas: comercial ? "Copa/cozinha" : "Cozinha",
		areas_servico: "Área de serviço",
		varandas: "Varanda",
		terracos: "Terraço",
		quintais: "Quintal",
		dependencias: "Dependência",
		lavabos: "Lavabo",
	};
	if (normal(imovel.tipo_imovel ?? "").includes("casa")) add("fachada:1", "Fachada", "fachada");
	if (/loja|ponto comercial/.test(normal((imovel.tipo_imovel ?? "").replaceAll("_", " "))))
		add("fachada:1", "Fachada e acesso da loja", "loja");
	for (const key of [
		"salas",
		"cozinhas",
		"areas_servico",
		"varandas",
		"terracos",
		"quintais",
		"dependencias",
	]) {
		const quantidade = count(key),
			names = [
				...new Set(
					fs
						.filter((caracteristica) => aliasesVistoria[key]?.includes(caracteristica.codigo))
						.map((caracteristica) => caracteristica.nome),
				),
			];
		const titles = Array.from({ length: quantidade }, (_, posicao) =>
			names.length > quantidade ? names.join(" / ") : (names[posicao] ?? labels[key] ?? key),
		);
		const occurrences: Record<string, number> = {};
		titles.forEach((name, posicao) => {
			occurrences[name] = (occurrences[name] ?? 0) + 1;
			add(
				`${key}:${String(posicao + 1)}`,
				titles.filter((titulo) => titulo === name).length > 1 ?
					`${name} ${String(occurrences[name])}`
				:	name,
				key,
			);
		});
	}
	const suites = Math.max(0, Math.min(50, imovel.suites ?? 0)),
		quartos = Math.max(0, Math.min(50, (imovel.quartos ?? 0) - suites));
	for (let numero = 1; numero <= quartos; numero++)
		add(
			`quartos:${String(numero)}`,
			`${comercial ? "Cômodo" : "Quarto"}${quartos > 1 ? ` ${String(numero)}` : ""}`,
			"quartos",
		);
	for (let numero = 1; numero <= suites; numero++) {
		const nome = `Suíte${suites > 1 ? ` ${String(numero)}` : ""}`;
		add(`suite_quarto:${String(numero)}`, `${nome} — quarto`, "quartos", nome);
		add(`suite_banheiro:${String(numero)}`, `${nome} — banheiro`, "banheiros", nome);
	}
	for (const [key, quantidade, label] of [
		[
			"banheiros",
			Math.max(0, (imovel.banheiros ?? 0) - suites - count("lavabos")),
			"Banheiro social",
		],
		["lavabos", count("lavabos"), "Lavabo"],
	] as const) {
		for (let numero = 1; numero <= Math.min(quantidade, 50); numero++)
			add(`${key}:${String(numero)}`, `${label}${quantidade > 1 ? ` ${String(numero)}` : ""}`, key);
	}
	const used = new Set([...Object.values(aliasesVistoria).flat(), "quarto", "suite_master"]);
	for (const caracteristica of fs.filter(
		(caracteristica) =>
			!used.has(caracteristica.codigo) &&
			!/garagem|estacionamento/.test(normal(`${caracteristica.codigo} ${caracteristica.nome}`)) &&
			/ambientes/i.test(caracteristica.grupo ?? ""),
	))
		add(`extra:${caracteristica.codigo}`, caracteristica.nome, "extra");
	return rooms;
}

/**
 * Candidates for furniture allocation, excluding room flags.
 *
 * @param fs - Catalog features.
 *
 * @returns Furniture and equipment candidates.
 */
export function itensDaVistoria(fs: CaracteristicaVistoria[]): CaracteristicaVistoria[] {
	const rooms = new Set([
		...Object.values(aliasesVistoria).flat(),
		"quarto",
		"suite_master",
		"mobiliado",
		"semi_mobiliado",
	]);
	return fs.filter(
		(caracteristica) =>
			caracteristicaDaVistoria(caracteristica) &&
			!rooms.has(caracteristica.codigo) &&
			!marcaDeMobilia(caracteristica) &&
			!/ambientes/i.test(caracteristica.grupo ?? "") &&
			(/mobilia|eletrodomestico/.test(normal(caracteristica.grupo ?? "")) ||
				itemDaCozinha(caracteristica) ||
				/sofa|cama|cortina|armario|rack|\btv\b|televis|mesa|cadeira|escrivaninha|ventilador|ar condicionado/.test(
					normal(`${caracteristica.codigo.replaceAll("_", " ")} ${caracteristica.nome}`),
				)),
	);
}

/**
 * Limits room-specific furniture while keeping generic fixtures selectable.
 *
 * @param caracteristica - Catalog item.
 * @param room - Target room.
 *
 * @returns Whether the item can be selected in this room.
 */
export function itemNoAmbiente(
	caracteristica: CaracteristicaVistoria,
	room: AmbienteInventario,
): boolean {
	if (itemDaCozinha(caracteristica)) return room.tipo === "cozinhas";
	const name = normal(caracteristica.nome);
	if ((name.includes("cama") && !name.includes("sofa")) || /armario.*quarto/.test(name))
		return ["quartos", "dependencias"].includes(room.tipo);
	if (/sofa|rack|\btv\b|televis|escrivaninha|mesa de jantar/.test(name))
		return !["banheiros", "lavabos", "cozinhas", "areas_servico", "fachada", "loja"].includes(
			room.tipo,
		);
	return true;
}

/**
 * Defaults unambiguous rooms only; explicit empty arrays suppress defaults.
 *
 * @param rooms - Current rooms.
 * @param fs - Selected property features.
 * @param salvo - Previously saved allocation.
 *
 * @returns Effective allocation without guessing ambiguous locations.
 */
export function distribuirMobilia(
	rooms: AmbienteInventario[],
	fs: CaracteristicaVistoria[],
	salvo: Record<string, string[]>,
): Record<string, string[]> {
	const candidates = itensDaVistoria(fs);
	const defaults = (caracteristica: CaracteristicaVistoria, room: AmbienteInventario) => {
		const name = normal(`${caracteristica.codigo.replaceAll("_", " ")} ${caracteristica.nome}`);
		const tipo =
			itemDaCozinha(caracteristica) ? "cozinhas"
			: /cama|armario.*quarto/.test(name) ? "quartos"
			: /sofa|rack/.test(name) ? "salas"
			: null;
		return tipo === room.tipo && rooms.filter((ambiente) => ambiente.tipo === tipo).length === 1;
	};
	return Object.fromEntries(
		rooms.map((ambiente) => [
			ambiente.id,
			(
				salvo[ambiente.id] ??
				candidates
					.filter((caracteristica) => defaults(caracteristica, ambiente))
					.map((caracteristica) => caracteristica.codigo)
			).filter((code) =>
				candidates.some(
					(caracteristica) =>
						caracteristica.codigo === code && itemNoAmbiente(caracteristica, ambiente),
				),
			),
		]),
	);
}
