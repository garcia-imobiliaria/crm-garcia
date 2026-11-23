import { expect, test } from "vitest";

import { areaProximaPin } from "../../src/mapeamento/contorno";

const pontos = [
	[-35, -7],
	[-34.999, -7],
	[-34.999, -6.999],
	[-35, -6.999],
] as const;
test("aceita interior e borda com até 50 metros, inclusive contorno invertido", () => {
	expect(areaProximaPin(pontos, [-34.9995, -6.9995])).toBe(true);
	expect(areaProximaPin(pontos, [-35.0004, -6.9995])).toBe(true);
	expect(areaProximaPin([...pontos].reverse(), [-35.0004, -6.9995])).toBe(true);
	expect(areaProximaPin(pontos, [-35.0006, -6.9995])).toBe(false);
	expect(areaProximaPin(pontos, [-35.0004, -7.0004])).toBe(false);
	expect(areaProximaPin([], [-35, -7])).toBe(false);
});
