import { expect, it } from "vitest";

import { mesmoTerreno } from "../lib/comparar-contorno";

const lote = [
	[-35, -7],
	[-34.9998, -7],
	[-34.9998, -6.9998],
	[-35, -6.9998],
] as const;
it("reconhece o mesmo terreno com pequena variação nas coordenadas", () => {
	expect(
		mesmoTerreno(
			lote,
			lote.map(([longitude, latitude]) => [longitude + 0.0000005, latitude - 0.0000005]),
		),
	).toBe(true);
	expect(mesmoTerreno(lote, [...lote].reverse())).toBe(true);
});
it("mantém lotes vizinhos separados, mesmo com área e formato iguais", () => {
	expect(
		mesmoTerreno(
			lote,
			lote.map(([longitude, latitude]) => [longitude + 0.0002, latitude]),
		),
	).toBe(false);
});
