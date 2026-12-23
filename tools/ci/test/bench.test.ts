import { describe, expect, test } from "vitest";

import { medianaDasRodadas, percentil, tabelaComparativa } from "../src/bench";

import type { Medicao } from "../src/bench";

describe("percentil", () => {
	test("pelo posto mais próximo, sem depender da ordem", () => {
		const valores = [10, 1, 9, 2, 8, 3, 7, 4, 6, 5];
		expect(percentil(valores, 50)).toBe(5);
		expect(percentil(valores, 95)).toBe(10);
		expect(percentil(valores, 100)).toBe(10);
		expect(percentil([42], 95)).toBe(42);
	});

	test("recusa lista vazia", () => {
		expect(() => percentil([], 50)).toThrow("sem amostras");
	});
});

const rodada = (fator: number): Medicao => ({
	bun: "1.4.4",
	build_ms: 1000 * fator,
	inicio_ms: 200 * fator,
	memoria_ociosa_mb: 300 * fator,
	memoria_apos_carga_mb: 400 * fator,
	rotas: { "/login": { p50_ms: 10 * fator, p95_ms: 20 * fator } },
});

describe("medianaDasRodadas", () => {
	test("toma a mediana de cada número entre as rodadas", () => {
		expect(medianaDasRodadas([rodada(3), rodada(1), rodada(2)])).toEqual(rodada(2));
	});

	test("recusa rodadas de versões diferentes do Bun", () => {
		expect(() => medianaDasRodadas([rodada(1), { ...rodada(1), bun: "1.5.0" }])).toThrow(
			"versões diferentes",
		);
	});
});

describe("tabelaComparativa", () => {
	test("mostra antes, depois e a variação de cada métrica", () => {
		const antes = rodada(1);
		const depois: Medicao = {
			bun: "1.5.0",
			build_ms: 900,
			inicio_ms: 250,
			memoria_ociosa_mb: 300,
			memoria_apos_carga_mb: 380,
			rotas: { "/login": { p50_ms: 8, p95_ms: 30 } },
		};
		expect(tabelaComparativa(antes, depois)).toBe(
			[
				"| Metric | Bun 1.4.4 | Bun 1.5.0 | Change |",
				"| --- | ---: | ---: | ---: |",
				"| Build | 1000 ms | 900 ms | -10.0% |",
				"| Start until ready | 200 ms | 250 ms | +25.0% |",
				"| Memory, idle | 300 MB | 300 MB | 0.0% |",
				"| Memory, after load | 400 MB | 380 MB | -5.0% |",
				"| `/login` p50 | 10 ms | 8 ms | -20.0% |",
				"| `/login` p95 | 20 ms | 30 ms | +50.0% |",
			].join("\n"),
		);
	});
});
