import { describe, expect, test } from "vitest";

import { defeitosDoCarregamento, diferencaDasExcecoes } from "../src/vigia-visual";

import type { GravacaoVisual, QuadroVisual } from "../src/vigia-visual";

const quadro = (tempo: number, itens: Record<string, number>, claro = 0): QuadroVisual => ({
	tempo,
	itens,
	claro,
});
const gravacao = (
	quadros: QuadroVisual[],
	deslocamentos: GravacaoVisual["deslocamentos"] = [],
): GravacaoVisual => ({ quadros, deslocamentos });
const regras = (gravada: GravacaoVisual, temaEscuro = false) =>
	defeitosDoCarregamento(gravada, temaEscuro).map((defeito) => defeito.regra);

describe("defeitosDoCarregamento: conteúdo que some e volta", () => {
	test("aponta os cartões que apareceram, sumiram e voltaram", () => {
		const [defeito] = defeitosDoCarregamento(
			gravacao([
				quadro(0, { "a Casa": 0.1, "h1 Imóveis": 0.01 }),
				quadro(300, { "h1 Imóveis": 0.01 }),
				quadro(700, { "a Casa": 0.1, "h1 Imóveis": 0.01 }),
			]),
			false,
		);
		expect(defeito?.regra).toBe("sumiu-e-voltou");
		expect(defeito?.detalhe).toContain("a Casa");
		expect(defeito?.detalhe).toContain("400 ms");
	});

	test("aceita conteúdo que chega aos poucos ou que sai de vez", () => {
		expect(
			regras(
				gravacao([
					quadro(0, { esqueleto: 0.4 }),
					quadro(300, { "h1 Imóveis": 0.01 }),
					quadro(600, { "a Casa": 0.1, "h1 Imóveis": 0.01 }),
				]),
			),
		).toEqual([]);
	});

	test("ignora um item pequeno, mas soma os que piscam juntos", () => {
		const piscar = (itens: Record<string, number>) =>
			gravacao([quadro(0, itens), quadro(100, {}), quadro(200, itens)]);
		expect(regras(piscar({ "button Mais": 0.005 }))).toEqual([]);
		expect(regras(piscar({ "li Ana": 0.015, "li Bia": 0.015 }))).toEqual(["sumiu-e-voltou"]);
	});
});

describe("defeitosDoCarregamento: a página pula", () => {
	test("soma os deslocamentos e aponta o que mais se mexeu", () => {
		const [defeito] = defeitosDoCarregamento(
			gravacao(
				[],
				[
					{ valor: 0.03, elemento: "p.aviso" },
					{ valor: 0.08, elemento: "section.lista" },
				],
			),
			false,
		);
		expect(defeito?.regra).toBe("pulou");
		expect(defeito?.detalhe).toContain("0.11");
		expect(defeito?.detalhe).toContain("section.lista");
	});

	test("aceita um deslocamento abaixo de 0,1", () => {
		expect(regras(gravacao([], [{ valor: 0.09, elemento: "p" }]))).toEqual([]);
	});
});

describe("defeitosDoCarregamento: clarão no tema escuro", () => {
	const claro = gravacao([quadro(0, {}, 0.02), quadro(200, {}, 0.55), quadro(500, {}, 0)]);

	test("aponta uma área clara grande no tema escuro", () => {
		const [defeito] = defeitosDoCarregamento(claro, true);
		expect(defeito?.regra).toBe("clarao");
		expect(defeito?.detalhe).toContain("55%");
	});

	test("no tema claro, o fundo claro é o esperado", () => {
		expect(regras(claro)).toEqual([]);
	});
});

describe("diferencaDasExcecoes", () => {
	const excecao = { onde: "/contatos 1280 escuro", regra: "pulou", issue: 148 } as const;

	test("um defeito listado não é novo; os outros são", () => {
		expect(
			diferencaDasExcecoes(
				excecao.onde,
				[
					{ regra: "pulou", detalhe: "" },
					{ regra: "clarao", detalhe: "x" },
				],
				[excecao],
			),
		).toEqual({ novos: [{ regra: "clarao", detalhe: "x" }], vencidas: [] });
	});

	test("uma exceção que não acontece mais está vencida", () => {
		expect(diferencaDasExcecoes(excecao.onde, [], [excecao])).toEqual({
			novos: [],
			vencidas: [excecao],
		});
	});

	test("a exceção de outra página não conta", () => {
		expect(
			diferencaDasExcecoes("/arquivo 1280 escuro", [{ regra: "pulou", detalhe: "" }], [excecao]),
		).toEqual({ novos: [{ regra: "pulou", detalhe: "" }], vencidas: [] });
	});
});
