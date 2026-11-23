import { expect, it } from "vitest";

import { areaAbrangePin } from "../../src/mapeamento/contorno";

it("reconhece casas no interior e na divisa sem incluir a vizinha externa", () => {
	const contorno = [
		[0, 0],
		[4, 0],
		[4, 1],
		[0, 1],
		[0, 0],
	] as const;
	for (const longitude of [0.5, 1.5, 2.5, 3.5, 4]) {
		expect(areaAbrangePin(contorno, [longitude, 0.5])).toBe(true);
	}
	expect(areaAbrangePin(contorno, [4.5, 0.5])).toBe(false);
});
