import { expect, test } from "vitest";

import { errosDoContrato, numerosACorrigir } from "../src";

const CPF = "529.982.247-25";
const CPF_ERRADO = "529.982.247-24";
const CNPJ = "11.222.333/0001-81";

/**
 * Pessoa do formulário de contrato.
 *
 * @param nome - Nome.
 * @param extra - O que muda.
 *
 * @returns A pessoa, sem documento.
 */
function pessoa(nome: string, extra: Record<string, unknown> = {}) {
	return {
		nome,
		tipo_pessoa: "fisica" as "fisica" | "juridica",
		cpf: "",
		cnpj: "",
		telefone: "",
		conjuge: null,
		...extra,
	};
}

test("cada número errado é apontado no próprio campo, com o nome da pessoa", () => {
	expect(
		errosDoContrato({
			locadores: [
				pessoa("Ana", {
					cpf: CPF,
					conjuge: pessoa("Beto", { cpf: CPF_ERRADO, telefone: "(00) 99999-0000" }),
				}),
			],
			locatarios: [pessoa("Loja", { tipo_pessoa: "juridica", cnpj: "11222333000180" })],
			fiadores: [pessoa("Caio", { cpf: "111.111.111-11" })],
			testemunhas: [
				{ nome: "Duda", cpf: "123" },
				{ nome: "", cpf: "456" },
			],
		}),
	).toEqual({
		"locadores.0.conjuge.cpf": "Beto: CPF inválido. Confira os números.",
		"locadores.0.conjuge.telefone": "Beto: Telefone inválido. Confira o DDD e o número.",
		"locatarios.0.cnpj": "Loja: CNPJ inválido. Confira os caracteres.",
		"fiadores.0.cpf": "Caio: CPF inválido. Confira os números.",
		"testemunhas.0.cpf": "Duda: CPF inválido. Confira os números.",
		"testemunhas.1.cpf": "Testemunha 2: CPF inválido. Confira os números.",
	});
});

test("vazio, participante de contrato externo e o campo que o tipo de pessoa esconde não são erro", () => {
	expect(
		errosDoContrato({
			locadores: [pessoa("Ana"), { nome: "Só o contato" }],
			locatarios: [
				pessoa("Loja", { tipo_pessoa: "juridica", cnpj: CNPJ, cpf: CPF_ERRADO }),
				pessoa("Beto", { cpf: CPF, cnpj: "1" }),
			],
		}),
	).toEqual({});
});

test("o número errado que o contrato já tinha é aceito, mesmo em outra posição; outro errado, não", () => {
	const gravado = {
		locadores: [pessoa("Ana", { cpf: CPF_ERRADO, telefone: "3222" })],
		locatarios: [],
		testemunhas: [{ nome: "Duda", cpf: "123" }],
	};
	expect(
		errosDoContrato(
			{
				locadores: [pessoa("Nova", { cpf: CPF }), pessoa("Ana", { cpf: "52998224724" })],
				locatarios: [pessoa("Ana 2", { telefone: "3222" })],
				testemunhas: [
					{ nome: "Outra", cpf: CPF },
					{ nome: "Duda", cpf: "123" },
				],
			},
			gravado,
		),
	).toEqual({});
	expect(
		Object.keys(
			errosDoContrato(
				{ ...gravado, locadores: [pessoa("Ana", { cpf: "529.982.247-23", telefone: "3222" })] },
				gravado,
			),
		),
	).toEqual(["locadores.0.cpf"]);
});

test("a correção pedida para gerar o documento é a de CPF e CNPJ, não a de telefone", () => {
	expect(
		numerosACorrigir({
			locadores: [pessoa("Ana", { cpf: CPF_ERRADO, telefone: "3222" })],
			locatarios: [pessoa("Loja", { tipo_pessoa: "juridica", cnpj: "1" })],
			testemunhas: [{ nome: "Duda", cpf: "123" }],
		}),
	).toEqual(["Corrija o CPF de Ana.", "Corrija o CNPJ de Loja.", "Corrija o CPF de Duda."]);
});
