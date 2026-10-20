import { expect, test } from "vitest";
import { idsProprios } from "../src/services/imoveisProprios";
test("proprietários padrão incluem imóveis futuros e regras explícitas prevalecem", () => {
	const d = {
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
	expect([...idsProprios(d)]).toEqual(["1", "2"]);
	expect([
		...idsProprios({
			...d,
			regras: [
				{ contato_id: "a", todos: false, imoveis: ["2"] },
				{ contato_id: "b", todos: true, imoveis: [] },
			],
		}),
	]).toEqual(["2", "3"]);
	expect([
		...idsProprios({ ...d, regras: [{ contato_id: "a", todos: false, imoveis: [] }] }),
	]).toEqual([]);
});
