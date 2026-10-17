import { describe, expect, test } from "vitest";

import { propertyListResponse } from "@crm/shared";
import { checked, countBy, SEED_COUNTS } from "@crm/testing";

import { como, seed } from "../support/stack";

type Profile = Parameters<typeof como>[0];

/**
 * Reads every page of a property list. Other files add properties to the same database, so
 * the tests below look at the seeded properties inside the result, never at global totals.
 *
 * @param perfil - Profile that lists.
 * @param query - Filter query string without `?`.
 *
 * @returns Every listed property plus the first page's metadata.
 */
async function listAll(perfil: Profile, query: string) {
	const items: { id: string; criado_em?: string }[] = [];
	let first: ReturnType<typeof propertyListResponse.parse> | undefined;
	for (let page = 1; ; page++) {
		const body = checked(
			await como(perfil).get(`/api/imoveis?${query}&limit=100&page=${String(page)}`),
			200,
			propertyListResponse,
		);
		first ??= body;
		items.push(...body.dados);
		if (page >= body.total_paginas) break;
	}
	return { items, first };
}

const seededIds = new Set(seed.properties.map((property) => property.id));

describe("baseline seed", () => {
	test("has the planned size and spread", () => {
		expect(seed.contacts).toHaveLength(SEED_COUNTS.contacts);
		expect(seed.properties).toHaveLength(SEED_COUNTS.properties);
		expect(seed.archiveEventIds).toHaveLength(SEED_COUNTS.archiveEvents);
		expect(seed.editRequestIds).toHaveLength(SEED_COUNTS.editRequests);
		expect(seed.deletionRequestIds).toHaveLength(SEED_COUNTS.deletionRequests);
		expect(seed.properties.filter((property) => property.publicado_site)).toHaveLength(
			SEED_COUNTS.published,
		);
		expect(seed.properties.filter((property) => property.publicar_portais)).toHaveLength(
			SEED_COUNTS.portals,
		);
		expect(Object.keys(countBy(seed.properties, (property) => property.status))).toHaveLength(5);
		expect(Object.keys(countBy(seed.properties, (property) => property.finalidade))).toHaveLength(
			7,
		);
		expect(Object.keys(countBy(seed.properties, (property) => property.tipo_imovel))).toHaveLength(
			6,
		);
	});

	test("each status filter returns exactly the seeded properties of that status", async () => {
		for (const status of ["disponivel", "reservado", "alugado", "vendido", "inativo"] as const) {
			const { items } = await listAll("gerente", `status=${status}`);
			const found = items.filter((item) => seededIds.has(item.id)).map((item) => item.id);
			const expected = seed.properties
				.filter((property) => property.status === status)
				.map((property) => property.id);
			expect([...found].sort(), status).toEqual([...expected].sort());
		}
	});

	test("purpose filters include every combination that contains the purpose", async () => {
		for (const purpose of ["venda", "aluguel", "temporada"]) {
			const { items } = await listAll("gerente", `status=todos&finalidade=${purpose}`);
			const found = items.filter((item) => seededIds.has(item.id)).map((item) => item.id);
			const expected = seed.properties
				.filter((property) => property.finalidade.split("_").includes(purpose))
				.map((property) => property.id);
			expect([...found].sort(), purpose).toEqual([...expected].sort());
		}
	});

	test("type filter returns the seeded properties of the type", async () => {
		const { items } = await listAll("gerente", "status=todos&tipo_imovel=terreno");
		const found = items.filter((item) => seededIds.has(item.id)).map((item) => item.id);
		const expected = seed.properties
			.filter((property) => property.tipo_imovel === "terreno")
			.map((property) => property.id);
		expect([...found].sort()).toEqual([...expected].sort());
	});

	test("an agent lists only own and shared properties", async () => {
		const { items } = await listAll("corretor", "status=todos");
		const found = items.filter((item) => seededIds.has(item.id)).map((item) => item.id);
		const expected = seed.properties
			.filter((property) => property.criado_por === "corretor" || property.visivel_corretores)
			.map((property) => property.id);
		expect([...found].sort()).toEqual([...expected].sort());
		expect(expected.length).toBeLessThan(seed.properties.length);
	});

	test("pages are consistent: sizes, no overlap, stable newest-first order", async () => {
		const query = "status=todos";
		const one = checked(
			await como("gerente").get(`/api/imoveis?${query}&limit=7&page=1`),
			200,
			propertyListResponse,
		);
		expect(one.dados).toHaveLength(7);
		expect(one.total_paginas).toBe(Math.ceil(one.total / 7));
		const two = checked(
			await como("gerente").get(`/api/imoveis?${query}&limit=7&page=2`),
			200,
			propertyListResponse,
		);
		const idsOne = new Set(one.dados.map((property) => property.id));
		expect(two.dados.some((property) => idsOne.has(property.id))).toBe(false);
		const again = checked(
			await como("gerente").get(`/api/imoveis?${query}&limit=7&page=1`),
			200,
			propertyListResponse,
		);
		expect(again.dados.map((property) => property.id)).toEqual(
			one.dados.map((property) => property.id),
		);
		const dates = [...one.dados, ...two.dados].map((property) => property.criado_em ?? "");
		expect(dates).toEqual([...dates].sort().reverse());
	});
});
