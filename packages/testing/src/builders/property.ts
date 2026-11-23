import { PROPERTY_TYPES } from "@crm/shared";

import { postalCode } from "../documents";
import { faker } from "../faker";

import type { PropertyInput, Purpose } from "@crm/shared";

type PropertyType = (typeof PROPERTY_TYPES)[number];

/** Price, size and room ranges that make a generated property plausible for its type. */
interface TypeProfile {
	label: string;
	sale: readonly [number, number];
	rent: readonly [number, number];
	area: readonly [number, number];
	bedrooms: readonly [number, number];
}

const PROFILES: Record<PropertyType, TypeProfile> = {
	apartamento: {
		label: "Apartamento",
		sale: [250_000, 1_800_000],
		rent: [1_200, 9_000],
		area: [35, 280],
		bedrooms: [1, 4],
	},
	casa: {
		label: "Casa",
		sale: [300_000, 2_500_000],
		rent: [1_500, 12_000],
		area: [70, 600],
		bedrooms: [2, 5],
	},
	terreno: {
		label: "Terreno",
		sale: [80_000, 900_000],
		rent: [800, 4_000],
		area: [150, 2_000],
		bedrooms: [0, 0],
	},
	sala_comercial: {
		label: "Sala comercial",
		sale: [150_000, 1_200_000],
		rent: [1_000, 8_000],
		area: [25, 200],
		bedrooms: [0, 0],
	},
	galpao: {
		label: "Galpão",
		sale: [500_000, 3_000_000],
		rent: [3_000, 20_000],
		area: [200, 1_500],
		bedrooms: [0, 0],
	},
	rural: {
		label: "Sítio",
		sale: [200_000, 5_000_000],
		rent: [1_000, 6_000],
		area: [1_000, 20_000],
		bedrooms: [1, 5],
	},
};

const NEIGHBORHOODS = [
	"Manaíra",
	"Tambaú",
	"Cabo Branco",
	"Bessa",
	"Altiplano",
	"Bancários",
	"Torre",
	"Centro",
	"Miramar",
	"Jardim Oceania",
] as const;

const STREETS = [
	"Avenida Epitácio Pessoa",
	"Rua Infante Dom Henrique",
	"Avenida Argemiro de Figueiredo",
	"Rua Deputado Odon Bezerra",
	"Avenida Cabo Branco",
	"Rua Rodrigues de Aquino",
] as const;

const PURPOSES_BY_WEIGHT: readonly { weight: number; value: Purpose }[] = [
	{ weight: 50, value: "venda" },
	{ weight: 30, value: "aluguel" },
	{ weight: 5, value: "venda_aluguel" },
	{ weight: 4, value: "venda_temporada" },
	{ weight: 3, value: "aluguel_temporada" },
	{ weight: 3, value: "venda_aluguel_temporada" },
	{ weight: 5, value: "temporada" },
];

/**
 * A random integer amount rounded to a "nice" step, so prices look like prices.
 *
 * @param range - Minimum and maximum amount.
 * @param step - Rounding step.
 *
 * @returns The rounded amount.
 */
function amount(range: readonly [number, number], step: number): number {
	const value = faker.number.int({ min: range[0], max: range[1] });
	return Math.max(step, Math.round(value / step) * step);
}

/**
 * Whether a value is one of the property types the builder has a profile for.
 *
 * @param value - Candidate type.
 *
 * @returns True for a known property type.
 */
function isPropertyType(value: unknown): value is PropertyType {
	return PROPERTY_TYPES.some((type) => type === value);
}

/**
 * A realistic property body for creation, valid for the API rules: address, purpose-coherent
 * prices with at most two decimals, coordinates inside João Pessoa and a unique title.
 *
 * @param overrides - Fields that replace the generated ones; `tipo_imovel` and `finalidade` also
 *   select the size and price ranges.
 *
 * @returns A property payload that passes the shared `propertyInput` contract.
 */
export function buildProperty(overrides: Partial<PropertyInput> = {}): PropertyInput {
	// A type or purpose given by the caller drives the generated sizes and prices.
	const type =
		isPropertyType(overrides.tipo_imovel) ?
			overrides.tipo_imovel
		:	faker.helpers.arrayElement(PROPERTY_TYPES);
	const profile = PROFILES[type];
	const purpose = overrides.finalidade ?? faker.helpers.weightedArrayElement(PURPOSES_BY_WEIGHT);
	const purposes = purpose.split("_");
	const neighborhood = faker.helpers.arrayElement(NEIGHBORHOODS);
	const bedrooms = faker.number.int({ min: profile.bedrooms[0], max: profile.bedrooms[1] });
	const isHome = bedrooms > 0;
	const area = faker.number.float({
		min: profile.area[0],
		max: profile.area[1],
		fractionDigits: 2,
	});
	return {
		titulo: `${profile.label} em ${neighborhood} ${faker.string.alphanumeric(5).toUpperCase()}`,
		descricao: faker.lorem.paragraph(),
		tipo_imovel: type,
		finalidade: purpose,
		status: "disponivel",
		logradouro: faker.helpers.arrayElement(STREETS),
		numero: String(faker.number.int({ min: 1, max: 2_500 })),
		bairro: neighborhood,
		cidade: "João Pessoa",
		estado: "PB",
		cep: postalCode(),
		latitude: faker.location.latitude({ min: -7.25, max: -7.05, precision: 6 }),
		longitude: faker.location.longitude({ min: -34.95, max: -34.79, precision: 6 }),
		area_util: area,
		area_total: Number((area * 1.15).toFixed(2)),
		quartos: bedrooms,
		suites: isHome ? faker.number.int({ min: 0, max: bedrooms }) : 0,
		banheiros: isHome ? faker.number.int({ min: 1, max: bedrooms + 1 }) : 1,
		vagas_garagem: isHome ? faker.number.int({ min: 0, max: 3 }) : 0,
		...(purposes.includes("venda") ? { valor_venda: amount(profile.sale, 5_000) } : {}),
		...(purposes.includes("aluguel") ? { valor_aluguel: amount(profile.rent, 50) } : {}),
		...(purposes.includes("temporada") ? { valor_temporada: amount([180, 900], 10) } : {}),
		...overrides,
	};
}
