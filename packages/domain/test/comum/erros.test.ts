import { expect, test } from "vitest";

import { restricaoUnicaViolada } from "../../src/comum/erros";

test("reconhece a violação de unicidade direta do pg", () => {
	expect(restricaoUnicaViolada({ code: "23505", constraint: "contratos_imovel_ativo" })).toBe(
		"contratos_imovel_ativo",
	);
});

test("reconhece a violação embrulhada pelo Drizzle (erro original em `cause`)", () => {
	const original = { code: "23505", constraint: "contato_conjuges_pkey" };
	expect(restricaoUnicaViolada(new Error("Failed query", { cause: original }))).toBe(
		"contato_conjuges_pkey",
	);
});

test("ignora outros erros", () => {
	expect(restricaoUnicaViolada({ code: "23503", constraint: "x" })).toBeUndefined();
	expect(restricaoUnicaViolada(new Error("qualquer"))).toBeUndefined();
	expect(restricaoUnicaViolada("texto")).toBeUndefined();
});
