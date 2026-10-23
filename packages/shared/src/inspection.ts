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
const normal = (s: string) =>
	s
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();

/**
 * Excludes building infrastructure regardless of the imported category.
 *
 * @param f - Catalog feature.
 *
 * @returns Whether the feature belongs to the private unit.
 */
export function caracteristicaDaVistoria(f: CaracteristicaVistoria): boolean {
	return !/condominio|infraestrutura|areas? comu(?:m|ns)/.test(
		normal(`${f.categoria} ${f.grupo ?? ""}`),
	);
}

/**
 * Identifies kitchen equipment.
 *
 * @param f - Catalog feature.
 *
 * @returns Whether allocation is restricted to kitchens.
 */
export function itemDaCozinha(f: CaracteristicaVistoria): boolean {
	return /micro.?ondas|geladeira|refrigerador|frigobar|air.?fryer|fogao|forno|cooktop|liquidificador|sanduicheira|lava.?loucas|maquina de lavar|cafeteira|coifa|exaustor|filtro de agua|armarios? (na |da )?cozinha/.test(
		normal(`${f.codigo.replaceAll("_", " ")} ${f.nome}`),
	);
}

/**
 * Identifies imported furnished flags without depending on an Imobzi code.
 *
 * @param f - Catalog feature.
 *
 * @returns Whether the feature is a furnished status flag.
 */
export function marcaDeMobilia(f: CaracteristicaVistoria): boolean {
	return (
		caracteristicaDaVistoria(f) &&
		/^(?:(?:semi[ -]?)?mobiliad[oa]|quarto mobiliado)$/.test(normal(f.nome).trim())
	);
}

/**
 * Recognizes imported furnished status as well as the canonical property field.
 *
 * @param p - Property status and selected features.
 * @param p.mobiliado - Canonical status.
 * @param p.caracteristicas - Selected catalog features.
 *
 * @returns Whether furniture belongs in its inspection inventory.
 */
export function mobiliadoNaVistoria(p: {
	mobiliado?: boolean | null;
	caracteristicas: CaracteristicaVistoria[];
}): boolean {
	return p.mobiliado === true || p.caracteristicas.some(marcaDeMobilia);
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
 * @param p - Current property inventory.
 *
 * @returns Rooms in inspection order.
 */
export function ambientesDaVistoria(p: InventarioVistoria): AmbienteInventario[] {
	const d = p.dados_complementares ?? {},
		fs = p.caracteristicas.filter(caracteristicaDaVistoria);
	const count = (k: string) =>
		Math.max(
			0,
			Math.min(
				50,
				Number(
					d[k] ??
						(fs.some((f) => aliasesVistoria[k]?.includes(f.codigo)) ||
						(k === "cozinhas" && fs.some(itemDaCozinha))
							? 1
							: 0),
				) || 0,
			),
		);
	const rooms: AmbienteInventario[] = [];
	const add = (id: string, nome: string, tipo: string, grupo = nome) =>
		rooms.push({ id, nome, tipo, grupo });
	const comercial =
		normal(typeof d.uso === "string" ? d.uso : "").includes("comercial") ||
		normal(p.tipo_imovel ?? "") === "loja";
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
	if (normal(p.tipo_imovel ?? "").includes("casa")) add("fachada:1", "Fachada", "fachada");
	if (/loja|ponto comercial/.test(normal((p.tipo_imovel ?? "").replaceAll("_", " "))))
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
		const n = count(key),
			names = [
				...new Set(fs.filter((f) => aliasesVistoria[key]?.includes(f.codigo)).map((f) => f.nome)),
			];
		const titles = Array.from({ length: n }, (_, i) =>
			names.length > n ? names.join(" / ") : (names[i] ?? labels[key] ?? key),
		);
		const occurrences: Record<string, number> = {};
		titles.forEach((name, i) => {
			occurrences[name] = (occurrences[name] ?? 0) + 1;
			add(
				`${key}:${String(i + 1)}`,
				titles.filter((t) => t === name).length > 1 ? `${name} ${String(occurrences[name])}` : name,
				key,
			);
		});
	}
	const suites = Math.max(0, Math.min(50, p.suites ?? 0)),
		quartos = Math.max(0, Math.min(50, (p.quartos ?? 0) - suites));
	for (let i = 1; i <= quartos; i++)
		add(
			`quartos:${String(i)}`,
			`${comercial ? "Cômodo" : "Quarto"}${quartos > 1 ? ` ${String(i)}` : ""}`,
			"quartos",
		);
	for (let i = 1; i <= suites; i++) {
		const nome = `Suíte${suites > 1 ? ` ${String(i)}` : ""}`;
		add(`suite_quarto:${String(i)}`, `${nome} — quarto`, "quartos", nome);
		add(`suite_banheiro:${String(i)}`, `${nome} — banheiro`, "banheiros", nome);
	}
	for (const [key, n, label] of [
		["banheiros", Math.max(0, (p.banheiros ?? 0) - suites - count("lavabos")), "Banheiro social"],
		["lavabos", count("lavabos"), "Lavabo"],
	] as const) {
		for (let i = 1; i <= Math.min(n, 50); i++)
			add(`${key}:${String(i)}`, `${label}${n > 1 ? ` ${String(i)}` : ""}`, key);
	}
	const used = new Set([...Object.values(aliasesVistoria).flat(), "quarto", "suite_master"]);
	for (const f of fs.filter(
		(f) =>
			!used.has(f.codigo) &&
			!/garagem|estacionamento/.test(normal(`${f.codigo} ${f.nome}`)) &&
			/ambientes/i.test(f.grupo ?? ""),
	))
		add(`extra:${f.codigo}`, f.nome, "extra");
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
		(f) =>
			caracteristicaDaVistoria(f) &&
			!rooms.has(f.codigo) &&
			!marcaDeMobilia(f) &&
			!/ambientes/i.test(f.grupo ?? "") &&
			(/mobilia|eletrodomestico/.test(normal(f.grupo ?? "")) ||
				itemDaCozinha(f) ||
				/sofa|cama|cortina|armario|rack|\btv\b|televis|mesa|cadeira|escrivaninha|ventilador|ar condicionado/.test(
					normal(`${f.codigo.replaceAll("_", " ")} ${f.nome}`),
				)),
	);
}

/**
 * Limits room-specific furniture while keeping generic fixtures selectable.
 *
 * @param f - Catalog item.
 * @param room - Target room.
 *
 * @returns Whether the item can be selected in this room.
 */
export function itemNoAmbiente(f: CaracteristicaVistoria, room: AmbienteInventario): boolean {
	if (itemDaCozinha(f)) return room.tipo === "cozinhas";
	const name = normal(f.nome);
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
	const defaults = (f: CaracteristicaVistoria, room: AmbienteInventario) => {
		const name = normal(`${f.codigo.replaceAll("_", " ")} ${f.nome}`);
		const tipo = itemDaCozinha(f)
			? "cozinhas"
			: /cama|armario.*quarto/.test(name)
				? "quartos"
				: /sofa|rack/.test(name)
					? "salas"
					: null;
		return tipo === room.tipo && rooms.filter((r) => r.tipo === tipo).length === 1;
	};
	return Object.fromEntries(
		rooms.map((r) => [
			r.id,
			(salvo[r.id] ?? candidates.filter((f) => defaults(f, r)).map((f) => f.codigo)).filter(
				(code) => candidates.some((f) => f.codigo === code && itemNoAmbiente(f, r)),
			),
		]),
	);
}
