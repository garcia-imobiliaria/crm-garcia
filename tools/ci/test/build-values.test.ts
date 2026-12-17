import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { valoresAusentes } from "../src/build-values";

const cli = join(import.meta.dirname, "../src/cli/check-build-values.ts");

describe("valoresAusentes", () => {
	test("lists the names whose value is missing, empty or blank, in the given order", () => {
		const ambiente = { CHAVE: "abc", VAZIA: "", BRANCA: "  " };
		expect(valoresAusentes(ambiente, ["CHAVE", "VAZIA", "FALTA", "BRANCA"])).toEqual([
			"VAZIA",
			"FALTA",
			"BRANCA",
		]);
	});

	test("is empty when every value is set", () => {
		expect(valoresAusentes({ UMA: "1", OUTRA: "x" }, ["UMA", "OUTRA"])).toEqual([]);
	});
});

describe("check-build-values CLI", () => {
	const rodar = (env: Record<string, string>, nomes: string[]) =>
		spawnSync("bun", [cli, ...nomes], {
			encoding: "utf8",
			env: { PATH: process.env.PATH, ...env },
		});

	test("fails and names each empty value as a GitHub error", () => {
		const resultado = rodar({ A: "ok", B: "" }, ["A", "B", "C"]);
		expect(resultado.status).toBe(1);
		expect(resultado.stdout).toContain("::error::B");
		expect(resultado.stdout).toContain("::error::C");
		expect(resultado.stdout).not.toContain("::error::A");
	});

	test("passes when every value is set", () => {
		expect(rodar({ A: "ok", B: "ok" }, ["A", "B"]).status).toBe(0);
	});
});
