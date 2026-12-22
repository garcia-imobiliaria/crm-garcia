import { expect, test } from "vitest";

import { ajustarNacionalidade, opcoesNacionalidade } from "../lib/nacionalidade";

test("as sugestões seguem o tratamento e o texto livre continua possível", () => {
	const masculino = opcoesNacionalidade("masculino").map((opcao) => opcao.value);
	const feminino = opcoesNacionalidade("feminino").map((opcao) => opcao.value);
	expect(masculino.slice(0, 2)).toEqual(["Brasileiro", "Português"]);
	expect(feminino.slice(0, 2)).toEqual(["Brasileira", "Portuguesa"]);
	// Sem tratamento definido, a lista usa a forma masculina.
	expect(opcoesNacionalidade("").map((opcao) => opcao.value)).toEqual(masculino);
	expect(opcoesNacionalidade("feminino").every((opcao) => opcao.value === opcao.label)).toBe(true);
});

test("a nacionalidade acompanha o tratamento sem sobrescrever o que foi digitado", () => {
	expect(ajustarNacionalidade("", "masculino")).toBe("Brasileiro");
	expect(ajustarNacionalidade("", "feminino")).toBe("Brasileira");
	expect(ajustarNacionalidade("", "")).toBe("");
	expect(ajustarNacionalidade("Brasileiro", "feminino")).toBe("Brasileira");
	expect(ajustarNacionalidade(" brasileira ", "masculino")).toBe("Brasileiro");
	expect(ajustarNacionalidade("Portuguesa", "masculino")).toBe("Portuguesa");
});

test("o valor digitado é aparado e começa com maiúscula", () => {
	expect(ajustarNacionalidade("  islandesa ", "feminino")).toBe("Islandesa");
	expect(ajustarNacionalidade("ítalo-brasileiro", "")).toBe("Ítalo-brasileiro");
});
