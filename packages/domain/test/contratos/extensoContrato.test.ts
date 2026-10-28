import { expect, test } from "vitest";

import * as extenso from "../../src/contratos/extensoContrato";

test("dinheiro por extenso: singular, centavos, centenas, milhares, milhões e bilhões", () => {
	for (const [valor, texto] of [
		["0", "zero reais"],
		["0.01", "um centavo"],
		["0.10", "dez centavos"],
		["1", "um real"],
		["1.01", "um real e um centavo"],
		["100", "cem reais"],
		["101.20", "cento e um reais e vinte centavos"],
		["1000", "mil reais"],
		["1001", "mil e um reais"],
		["1250.59", "mil duzentos e cinquenta reais e cinquenta e nove centavos"],
		["1000000", "um milhão de reais"],
		["2000000.50", "dois milhões de reais e cinquenta centavos"],
		["1000000000", "um bilhão de reais"],
		[
			"9999999999.99",
			"nove bilhões novecentos e noventa e nove milhões novecentos e noventa e nove mil novecentos e noventa e nove reais e noventa e nove centavos",
		],
	] as const)
		expect(extenso.monetario(valor), valor).toBe(texto);
	expect(extenso.dinheiro("1234.56")).toBe(
		"R$ 1.234,56 (mil duzentos e trinta e quatro reais e cinquenta e seis centavos)",
	);
	expect(extenso.decimal(extenso.centavos("0.30") - extenso.centavos("0.20"))).toBe("0.10");
	for (const valor of ["1.999", "-1", "1,50", "NaN"])
		expect(() => extenso.dinheiro(valor), valor).toThrow();
});

test("datas por extenso e prazos usam calendário, ano bissexto e dias residuais", () => {
	expect(extenso.data("2025-05-22")).toBe(
		"22/05/2025 (vinte e dois de maio de dois mil e vinte e cinco)",
	);
	expect(extenso.data("2024-02-01")).toMatch(/primeiro de fevereiro/);
	for (const [inicio, fim, meses, dias] of [
		["2025-05-22", "2026-05-22", 12, 0],
		["2024-02-29", "2025-02-28", 12, 0],
		["2024-02-29", "2025-03-01", 12, 1],
		["2025-01-31", "2025-02-28", 1, 0],
		["2024-01-31", "2024-02-29", 1, 0],
		["2025-01-31", "2025-03-30", 1, 30],
		["2024-02-28", "2024-03-01", 0, 2],
		["2025-02-28", "2025-03-01", 0, 1],
	] as const) {
		const calculado = extenso.prazo(inicio, fim);
		expect([calculado.meses, calculado.dias], `${inicio} ${fim}`).toEqual([meses, dias]);
	}
	expect(extenso.prazo("2025-01-01", "2025-02-02").texto).toBe("1 (um) mês e 1 (um) dia");
	expect(() => extenso.data("2025-02-29")).toThrow();
	expect(() => extenso.data("2025-04-31")).toThrow();
	expect(() => extenso.prazo("2025-01-02", "2025-01-01")).toThrow();
});

test("quantidades e valores marcados com R$ no texto livre", () => {
	expect(extenso.quantidade("30", "dia", "dias")).toBe("30 (trinta) dias");
	expect(extenso.quantidade("1", "dia", "dias")).toBe("1 (um) dia");
	expect(extenso.valoresNoTexto("Ana — 50% — R$ 75.000,00; conta 1234-5")).toBe(
		"Ana — 50% — R$ 75.000,00 (setenta e cinco mil reais); conta 1234-5",
	);
	// Valor que já tem extenso não é repetido.
	expect(extenso.valoresNoTexto("R$ 10,00 (dez reais)")).toBe("R$ 10,00 (dez reais)");
});
