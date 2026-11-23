import { faker } from "../faker";

import { buildProperty } from "./property";

import type { ArchiveEventInput } from "@crm/shared";

/**
 * An archive event body: a past deal with its origin and a snapshot of the property.
 *
 * @param overrides - Fields that replace the generated ones.
 *
 * @returns An archive payload that passes the shared `archiveEventInput` contract.
 */
export function buildArchiveEvent(overrides: Partial<ArchiveEventInput> = {}): ArchiveEventInput {
	return {
		data_evento: faker.date.past({ years: 2 }).toISOString().slice(0, 10),
		origem: faker.helpers.weightedArrayElement([
			{ weight: 60, value: "imobiliaria" as const },
			{ weight: 25, value: "concorrente" as const },
			{ weight: 15, value: "externo" as const },
		]),
		dados: buildProperty({ status: faker.helpers.arrayElement(["vendido", "alugado"] as const) }),
		...overrides,
	};
}
