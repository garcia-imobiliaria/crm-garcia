import { expect, test } from "vitest";

import { idsProprios } from "../../src/contratos/imoveisProprios";

test("proprietários padrão incluem imóveis futuros e regras explícitas prevalecem", () => {
	const configuracao = {
		versao: 1,
		regras: [],
		proprietarios: [
			{
				id: "a",
				nome: "Nivaldo",
				padrao: true,
				imoveis: [
					{ id: "1", endereco: "A", foto: null, inquilinos: [] },
					{ id: "2", endereco: "B", foto: null, inquilinos: [] },
				],
			},
			{
				id: "b",
				nome: "Outro",
				padrao: false,
				imoveis: [{ id: "3", endereco: "C", foto: null, inquilinos: [] }],
			},
		],
	};
	expect([...idsProprios(configuracao)]).toEqual(["1", "2"]);
	expect([
		...idsProprios({
			...configuracao,
			regras: [
				{ contato_id: "a", todos: false, imoveis: ["2"] },
				{ contato_id: "b", todos: true, imoveis: [] },
			],
		}),
	]).toEqual(["2", "3"]);
	expect([
		...idsProprios({ ...configuracao, regras: [{ contato_id: "a", todos: false, imoveis: [] }] }),
	]).toEqual([]);
});
