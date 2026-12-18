import { describe, expect, test } from "vitest";

import { avisoPendente, dataDaNovidade, lerNovidades, novidadesDaVersao } from "../lib/novidades";

const texto = [
	"# Novidades",
	"",
	"Texto de abertura.",
	"",
	"## [Unreleased]",
	"",
	"- Ainda não lançado.",
	"",
	"## [0.3.0] - 2026-02-03",
	"",
	"- Primeira novidade.",
	"- Segunda novidade.",
	"",
	"## [0.2.1] - 2026-01-20",
	"",
	"## [0.2.0] - 2026-01-02",
	"",
	"- Antiga.",
	"",
].join("\n");

describe("lerNovidades", () => {
	test("lists the dated versions in file order, without Unreleased", () => {
		expect(lerNovidades(texto).map((novidade) => novidade.versao)).toEqual([
			"0.3.0",
			"0.2.1",
			"0.2.0",
		]);
	});

	test("reads the date and one item per bullet", () => {
		expect(lerNovidades(texto)[0]).toEqual({
			versao: "0.3.0",
			data: "2026-02-03",
			itens: ["Primeira novidade.", "Segunda novidade."],
		});
	});

	test("a version without bullets has no items", () => {
		expect(lerNovidades(texto)[1]?.itens).toEqual([]);
	});

	test("an empty file has no versions", () => {
		expect(lerNovidades("# Novidades\n")).toEqual([]);
	});
});

describe("dataDaNovidade", () => {
	test.each([
		["2026-12-18", "18/12/2026"],
		["2026-01-02", "02/01/2026"],
	])("%s is %s", (data, esperado) => {
		expect(dataDaNovidade(data)).toBe(esperado);
	});
});

describe("novidadesDaVersao", () => {
	const novidades = lerNovidades(texto);

	test("finds the items of the version", () => {
		expect(novidadesDaVersao(novidades, "0.3.0")).toHaveLength(2);
	});

	test("is empty for a version without items or without a section", () => {
		expect(novidadesDaVersao(novidades, "0.2.1")).toEqual([]);
		expect(novidadesDaVersao(novidades, "9.9.9")).toEqual([]);
	});
});

describe("avisoPendente", () => {
	const novidades = lerNovidades(texto);

	test("shows to someone who never saw a version, when it has notes", () => {
		expect(avisoPendente(novidades, "0.3.0", null)).toBe(true);
	});

	test("shows to someone who saw an older version", () => {
		expect(avisoPendente(novidades, "0.3.0", "0.2.0")).toBe(true);
	});

	test("does not show again once the current version was seen", () => {
		expect(avisoPendente(novidades, "0.3.0", "0.3.0")).toBe(false);
	});

	test("does not show a version without notes", () => {
		expect(avisoPendente(novidades, "0.2.1", null)).toBe(false);
	});
});
