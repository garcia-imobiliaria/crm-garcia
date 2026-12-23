import { describe, expect, test } from "vitest";

import { menuAbertoDoCookie, valorDoCookieMenu } from "../lib/menu-lateral";

describe("menu lateral", () => {
	test("aberto quando não há escolha ou o valor é desconhecido", () => {
		for (const valor of [undefined, "", "talvez"]) expect(menuAbertoDoCookie(valor)).toBe(true);
	});

	test("recolhido só quando o navegador escolheu recolher", () => {
		expect(menuAbertoDoCookie("recolhido")).toBe(false);
		expect(menuAbertoDoCookie("aberto")).toBe(true);
	});

	test("o valor gravado volta como a mesma escolha", () => {
		for (const aberto of [true, false])
			expect(menuAbertoDoCookie(valorDoCookieMenu(aberto))).toBe(aberto);
	});
});
