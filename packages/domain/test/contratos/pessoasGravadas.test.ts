import { expect, test } from "vitest";

import { reconhecerPessoas } from "../../src/contratos/pessoasGravadas";
import { locacao, pessoa } from "../apoio/contratos";

const [ID_A, ID_B, ID_C] = [
	"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
	"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
	"cccccccc-cccc-4ccc-8ccc-cccccccccccc",
];

/** Contrato gravado: Ana com o cônjuge Beto, e Carla como inquilina. */
const gravado = () => ({
	...locacao("caucao"),
	locadores: [
		{
			...pessoa("Ana", "52998224725"),
			contato_id: ID_A,
			conjuge: { ...pessoa("Beto", ""), contato_id: ID_B },
		},
	],
	locatarios: [{ ...pessoa("Carla", "11144477735"), contato_id: ID_C }],
});

test("pessoas repetidas recebem o contato do envio anterior, mesmo em outra posição ou papel", () => {
	const dados = {
		...locacao("caucao"),
		locadores: [pessoa("Carla", "111.444.777-35")],
		locatarios: [{ ...pessoa("Beto", "39053344705"), conjuge: pessoa("Ana", "529.982.247-25") }],
	};
	reconhecerPessoas(dados, gravado());
	expect(dados.locadores[0]?.contato_id).toBe(ID_C);
	expect(dados.locatarios[0]?.contato_id).toBe(ID_B);
	expect(dados.locatarios[0]?.conjuge.contato_id).toBe(ID_A);
});

test("outro nome, outro CPF ou um contato já em uso não são a mesma pessoa", () => {
	const dados = {
		...locacao("caucao"),
		locadores: [pessoa("Ana Maria", "52998224725"), pessoa("Ana", "39053344705")],
		locatarios: [{ ...pessoa("Carla", ""), contato_id: ID_C }, pessoa("Carla", "")],
	};
	reconhecerPessoas(dados, gravado());
	expect(
		[...dados.locadores, ...dados.locatarios].map((participante) => participante.contato_id),
	).toEqual([null, null, ID_C, null]);
});
