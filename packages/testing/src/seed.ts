import {
	archiveWriteResponse,
	closingResponse,
	contactWriteResponse,
	createdIdResponse,
	featureCatalogResponse,
	galleryResponse,
	PROPERTY_STATUSES,
	PROPERTY_TYPES,
	propertyCreatedResponse,
	propertyWriteResponse,
	PURPOSES,
} from "@crm/shared";

import { emailTeste, SENHA_TESTE } from "./accounts";
import { presente } from "./assert";
import { buildArchiveEvent } from "./builders/archive";
import { buildContact } from "./builders/contact";
import { buildProperty } from "./builders/property";
import { faker } from "./faker";
import { png } from "./images";
import { checked } from "./stack-client";

import type { Perfil, PropertyInput, PropertyOwnerShare } from "@crm/shared";

import type { Session, StackClient } from "./stack-client";

type PropertyType = (typeof PROPERTY_TYPES)[number];
type PropertyStatus = (typeof PROPERTY_STATUSES)[number];
type Purpose = (typeof PURPOSES)[number];

/** Profiles that create data in the baseline. */
type Actor = "administrador" | "gerente" | "corretor";

/** Counts the baseline is built to, so tests can assert against them. */
export const SEED_COUNTS = {
	contacts: 80,
	properties: 40,
	published: 6,
	portals: 4,
	archiveEvents: 5,
	editRequests: 3,
	deletionRequests: 2,
} as const;

/** A property created by the seed, with what a test needs to find and judge it. */
export interface SeededProperty {
	id: string;
	titulo: string;
	tipo_imovel: PropertyType;
	finalidade: Purpose;

	/** Status after the whole seed ran (the closing turns one property into `vendido`). */
	status: PropertyStatus;

	/** Profile of the account that created it. */
	criado_por: Perfil;
	visivel_corretores: boolean;
	publicado_site: boolean;
	publicar_portais: boolean;
	photos: number;
	features: number;
	owners: number;
}

/** Everything the seed created, by category. */
export interface SeedManifest {
	contacts: { id: string; criado_por: Perfil }[];
	properties: SeededProperty[];
	archiveEventIds: string[];
	closing: { propertyId: string; eventId: string };
	editRequestIds: string[];
	deletionRequestIds: string[];
}

/** Options of {@link seedBaseline}. */
export interface SeedOptions {
	/** Logged-in sessions to reuse; missing profiles are logged in with the test accounts. */
	sessions?: Partial<Record<Perfil, Session>>;

	/** Whether properties get photos (default). Turn off where uploads are not stored, as on Vercel. */
	photos?: boolean;
}

/** What one property will look like before it is created. */
export interface PropertyPlan {
	tipo_imovel: PropertyType;
	finalidade: Purpose;
	status: PropertyStatus;
	autor: Actor;
	visivel_corretores: boolean;
	publicado_site: boolean;
	publicar_portais: boolean;
	photos: number;
	features: number;
	owners: 0 | 1 | 2;
}

const TYPE_GROUP: Record<PropertyType, string> = {
	apartamento: "residencial",
	casa: "residencial",
	sala_comercial: "comercial",
	galpao: "comercial",
	terreno: "terreno",
	rural: "rural",
};

/**
 * Whether a profile manages the agency (administrator or manager).
 *
 * @param autor - Profile to test.
 *
 * @returns True for administrator and manager.
 */
const isManagement = (autor: PropertyPlan["autor"]) => autor !== "corretor";

/**
 * Lays out the properties before creating any, so the dependent scenarios (published,
 * portals, closing, edit and deletion requests) get properties that fit and never overlap.
 *
 * @param options - Seed options; only `photos` matters here.
 * @param options.photos - False plans every property without photos, and nothing else changes.
 *
 * @returns One plan per property.
 */
export function planProperties({
	photos = true,
}: Pick<SeedOptions, "photos"> = {}): PropertyPlan[] {
	const authors = ["corretor", "gerente", "administrador", "gerente"] as const;
	const plans = Array.from({ length: SEED_COUNTS.properties }, (_, position): PropertyPlan => {
		const autor = presente(authors[position % authors.length], "autor");
		const slot = position % 10;
		return {
			tipo_imovel: presente(PROPERTY_TYPES[position % PROPERTY_TYPES.length], "tipo"),
			finalidade: presente(PURPOSES[position % PURPOSES.length], "finalidade"),
			// 60 % available, the rest spread over the other statuses.
			status: slot < 6 ? "disponivel" : presente(PROPERTY_STATUSES[slot - 5], "status"),
			autor,
			visivel_corretores: isManagement(autor) && position % 3 !== 0,
			publicado_site: false,
			publicar_portais: false,
			photos:
				faker.datatype.boolean({ probability: 0.7 }) ? faker.number.int({ min: 1, max: 4 }) : 0,
			features:
				faker.datatype.boolean({ probability: 0.5 }) ? faker.number.int({ min: 2, max: 4 }) : 0,
			owners: faker.helpers.weightedArrayElement([
				{ weight: 40, value: 0 as const },
				{ weight: 40, value: 1 as const },
				{ weight: 20, value: 2 as const },
			]),
		};
	});
	const availableByManagement = plans.filter(
		(plan) => plan.status === "disponivel" && isManagement(plan.autor),
	);
	for (const plan of availableByManagement.slice(0, SEED_COUNTS.published))
		plan.publicado_site = true;
	for (const plan of availableByManagement.slice(
		SEED_COUNTS.published,
		SEED_COUNTS.published + SEED_COUNTS.portals,
	))
		plan.publicar_portais = true;
	// Dropped after planning, so both variants draw the same random values.
	return photos ? plans : plans.map((plan) => ({ ...plan, photos: 0 }));
}

/**
 * Picks feature codes that apply to a property type (the API rejects the others).
 *
 * @param catalog - Active features of the "imovel" category with the groups they apply to.
 * @param tipo - Base property type.
 * @param count - How many to pick.
 *
 * @returns Distinct feature codes.
 */
function pickFeatures(
	catalog: { codigo: string; grupos_tipo: string[] }[],
	tipo: PropertyType,
	count: number,
): string[] {
	const group = TYPE_GROUP[tipo];
	const fitting = catalog.filter(
		(feature) => feature.grupos_tipo.length === 0 || feature.grupos_tipo.includes(group),
	);
	return faker.helpers.arrayElements(fitting, count).map((feature) => feature.codigo);
}

/**
 * Owner entries whose shares add up to 100.
 *
 * @param ids - Contact ids; one or two.
 *
 * @returns The `proprietarios` list of the property body.
 */
function ownerShares(ids: string[]): PropertyOwnerShare[] {
	return ids.length === 1 ?
			ids.map((id) => ({ id, percentual: 100 }))
		:	ids.map((id, position) => ({ id, percentual: position === 0 ? 60 : 40 }));
}

/**
 * Logs in the profiles the seed acts as, reusing sessions that were handed in.
 *
 * @param client - Stack client.
 * @param given - Sessions to reuse.
 *
 * @returns One session per acting profile.
 */
async function sessionsFor(
	client: StackClient,
	given: SeedOptions["sessions"] = {},
): Promise<Record<Actor, Session>> {
	const login = async (perfil: Actor) =>
		given[perfil] ?? (await client.login(emailTeste(perfil), SENHA_TESTE));
	return {
		administrador: await login("administrador"),
		gerente: await login("gerente"),
		corretor: await login("corretor"),
	};
}

/**
 * Fills the stack with a realistic baseline through the panel API: contacts, properties of every
 * type, purpose and status with photos, features and owners, published and portal listings,
 * archive events, a sale closing and pending edit and deletion requests. Nothing is inserted with
 * SQL, so the seed keeps working through the server and schema refactors. It is deterministic for
 * a given `TEST_SEED` and call order.
 *
 * @param client - Stack client pointing at the panel.
 * @param options - Sessions to reuse and whether to upload photos.
 *
 * @returns Ids and attributes of everything created.
 */
export async function seedBaseline(
	client: StackClient,
	options: SeedOptions = {},
): Promise<SeedManifest> {
	const sessions = await sessionsFor(client, options.sessions);

	const catalog = checked(
		await sessions.administrador.get("/api/caracteristicas"),
		200,
		featureCatalogResponse,
	).dados.filter((feature) => feature.ativo && feature.categoria === "imovel");

	// Contacts: managers' contacts are visible to management only; an agent can only link
	// contacts they created, so agents get their own pool.
	const contacts: SeedManifest["contacts"] = [];
	for (let contactNumber = 0; contactNumber < SEED_COUNTS.contacts; contactNumber++) {
		const autor =
			contactNumber % 8 < 5 ?
				contactNumber % 2 === 0 ?
					"gerente"
				:	"administrador"
			:	"corretor";
		const created = checked(
			await sessions[autor].post("/api/contatos", buildContact()),
			201,
			contactWriteResponse,
		).dados;
		contacts.push({ id: created.id, criado_por: autor });
	}
	const poolFor = (autor: PropertyPlan["autor"]) =>
		contacts.filter((contact) =>
			autor === "corretor" ? contact.criado_por === "corretor" : contact.criado_por !== "corretor",
		);

	const plans = planProperties(options);
	const properties: SeededProperty[] = [];
	const updatedAt = new Map<string, string>();
	for (const plan of plans) {
		const session = sessions[plan.autor];
		const owners = faker.helpers
			.arrayElements(poolFor(plan.autor), plan.owners)
			.map((contact) => contact.id);
		const input: Partial<PropertyInput> = {
			tipo_imovel: plan.tipo_imovel,
			finalidade: plan.finalidade,
			status: plan.status,
			visivel_corretores: plan.visivel_corretores,
			publicado_site: plan.publicado_site,
			publicar_portais: plan.publicar_portais,
			...(plan.features > 0 ?
				{ caracteristicas: pickFeatures(catalog, plan.tipo_imovel, plan.features) }
			:	{}),
			...(owners.length > 0 ? { proprietarios: ownerShares(owners) } : {}),
		};
		const created = checked(
			await session.post("/api/imoveis", buildProperty(input)),
			201,
			propertyCreatedResponse,
		).dados;
		for (let photoNumber = 0; photoNumber < plan.photos; photoNumber++) {
			const rgb: [number, number, number] = [
				faker.number.int({ min: 40, max: 230 }),
				faker.number.int({ min: 40, max: 230 }),
				faker.number.int({ min: 40, max: 230 }),
			];
			checked(
				await session.upload(`/api/imoveis/${created.id}/fotos`, png({ rgb }), "image/png"),
				201,
				galleryResponse,
			);
		}
		updatedAt.set(created.id, presente(created.atualizado_em, "atualizado_em"));
		properties.push({
			id: created.id,
			titulo: presente(created.titulo ?? undefined, "titulo"),
			tipo_imovel: plan.tipo_imovel,
			finalidade: plan.finalidade,
			status: plan.status,
			criado_por: plan.autor,
			visivel_corretores: plan.visivel_corretores,
			publicado_site: plan.publicado_site,
			publicar_portais: plan.publicar_portais,
			photos: plan.photos,
			features: plan.features,
			owners: owners.length,
		});
	}

	// Archive: past deals registered by a manager.
	const archiveEventIds: string[] = [];
	for (let eventNumber = 0; eventNumber < SEED_COUNTS.archiveEvents; eventNumber++) {
		const event = checked(
			await sessions.gerente.post("/api/arquivo", buildArchiveEvent()),
			201,
			archiveWriteResponse,
		).dados;
		archiveEventIds.push(event.id);
	}

	// One sale closing on an available, unpublished property that is for sale.
	const forClosing = presente(
		properties.find(
			(property) =>
				property.status === "disponivel" &&
				property.finalidade.includes("venda") &&
				!property.publicado_site &&
				!property.publicar_portais &&
				property.criado_por !== "corretor",
		),
		"imóvel para o fechamento",
	);
	const sold = checked(
		await sessions.gerente.post(`/api/imoveis/${forClosing.id}/fechamento`, {
			modalidade: "venda",
			data_evento: faker.date.recent({ days: 30 }).toISOString().slice(0, 10),
			valor: faker.number.int({ min: 200, max: 900 }) * 1000,
			atualizado_em: presente(updatedAt.get(forClosing.id), "atualizado_em"),
		}),
		201,
		closingResponse,
	);
	forClosing.status = sold.status_imovel;

	// Pending edit requests: an agent edits properties shared by managers.
	const editable = properties.filter(
		(property) =>
			property.status === "disponivel" &&
			property.visivel_corretores &&
			property.criado_por !== "corretor",
	);
	const editRequestIds: string[] = [];
	for (const property of editable.slice(0, SEED_COUNTS.editRequests)) {
		const pending = checked(
			await sessions.corretor.put(`/api/imoveis/${property.id}`, {
				titulo: `${property.titulo} (revisado)`,
			}),
			202,
			propertyWriteResponse,
		);
		if (!("pendente" in pending)) throw new Error("A edição deveria ficar pendente.");
		editRequestIds.push(pending.solicitacao_id);
	}
	if (editRequestIds.length < SEED_COUNTS.editRequests)
		throw new Error(
			"O seed não encontrou imóveis compartilhados suficientes para os pedidos de edição.",
		);

	// Pending deletion requests on the agent's own available properties.
	const deletable = properties.filter(
		(property) => property.status === "disponivel" && property.criado_por === "corretor",
	);
	const deletionRequestIds: string[] = [];
	for (const property of deletable.slice(0, SEED_COUNTS.deletionRequests)) {
		const request = checked(
			await sessions.corretor.post(`/api/imoveis/${property.id}/solicitacoes-exclusao`, {
				motivo: faker.lorem.sentence(),
			}),
			201,
			createdIdResponse,
		);
		deletionRequestIds.push(request.dados.id);
	}
	if (deletionRequestIds.length < SEED_COUNTS.deletionRequests)
		throw new Error(
			"O seed não encontrou imóveis do corretor suficientes para os pedidos de exclusão.",
		);

	return {
		contacts,
		properties,
		archiveEventIds,
		closing: { propertyId: forClosing.id, eventId: sold.evento_id },
		editRequestIds,
		deletionRequestIds,
	};
}

/**
 * Counts items by a key, for the summary and for assertions against the manifest.
 *
 * @param items - Items to count.
 * @param key - Picks the group of an item.
 *
 * @returns Item count per group.
 */
export function countBy<T>(items: readonly T[], key: (item: T) => string): Record<string, number> {
	const counts: Record<string, number> = {};
	for (const item of items) {
		const group = key(item);
		counts[group] = (counts[group] ?? 0) + 1;
	}
	return counts;
}

/**
 * One-paragraph description of a manifest, printed when a seeded environment starts.
 *
 * @param manifest - Result of {@link seedBaseline}.
 *
 * @returns A multi-line summary.
 */
export function summarizeSeed(manifest: SeedManifest): string {
	const format = (counts: Record<string, number>) =>
		Object.entries(counts)
			.map(([name, count]) => `${name}=${String(count)}`)
			.join(" ");
	return [
		`contatos: ${String(manifest.contacts.length)}`,
		`imóveis: ${String(manifest.properties.length)} (${format(countBy(manifest.properties, (property) => property.status))})`,
		`por finalidade: ${format(countBy(manifest.properties, (property) => property.finalidade))}`,
		`por tipo: ${format(countBy(manifest.properties, (property) => property.tipo_imovel))}`,
		`publicados no site: ${String(manifest.properties.filter((property) => property.publicado_site).length)}; nos portais: ${String(manifest.properties.filter((property) => property.publicar_portais).length)}`,
		`arquivo: ${String(manifest.archiveEventIds.length)} eventos; fechamento: 1`,
		`pedidos pendentes: ${String(manifest.editRequestIds.length)} de edição, ${String(manifest.deletionRequestIds.length)} de exclusão`,
	].join("\n");
}
