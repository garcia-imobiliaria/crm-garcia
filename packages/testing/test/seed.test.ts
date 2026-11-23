import { beforeEach, describe, expect, test } from "vitest";

import { faker } from "../src/faker";
import { planProperties } from "../src/seed";

beforeEach(() => {
	faker.seed(20260101);
});

describe("planProperties", () => {
	test("plans photos by default", () => {
		expect(planProperties().some((plan) => plan.photos > 0)).toBe(true);
	});

	test("without photos, plans the same properties and no upload", () => {
		const withPhotos = planProperties();
		faker.seed(20260101);
		const without = planProperties({ photos: false });
		expect(without.map((plan) => plan.photos)).toEqual(withPhotos.map(() => 0));
		const rest = withPhotos.map((plan) => ({ ...plan, photos: 0 }));
		expect(without).toEqual(rest);
	});
});
