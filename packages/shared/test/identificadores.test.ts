import { describe, expect, test } from "vitest";

import { cepValido, cnpjValido, cpfValido, errosDeIdentificadores, telefoneValido } from "../src";

describe("documentos, telefone e CEP", () => {
	test("CPF é conferido pelos dígitos verificadores, com ou sem pontuação", () => {
		for (const cpf of ["529.982.247-25", "52998224725", "111.444.777-35", "123.456.789-09"])
			expect(cpfValido(cpf), cpf).toBe(true);
		for (const cpf of [
			"529.982.247-24",
			"529.982.247-15",
			"111.111.111-11",
			"000.000.000-00",
			"5299822472",
			"529982247250",
			"abc.982.247-25",
		])
			expect(cpfValido(cpf), cpf).toBe(false);
	});

	test("CNPJ numérico e alfanumérico seguem os dígitos verificadores da Receita", () => {
		// 12.ABC.345/01DE-35 é o exemplo oficial do cálculo alfanumérico.
		for (const cnpj of ["11.222.333/0001-81", "11222333000181", "12.ABC.345/01DE-35"])
			expect(cnpjValido(cnpj), cnpj).toBe(true);
		expect(cnpjValido("12abc34501de35")).toBe(true);
		for (const cnpj of [
			"11.222.333/0001-80",
			"12.ABC.345/01DE-36",
			"12.ABC.345/01DF-35",
			"11.111.111/1111-11",
			"00.000.000/0000-00",
			"12.ABC.345/01DE-3A",
			"1122233300018",
		])
			expect(cnpjValido(cnpj), cnpj).toBe(false);
	});

	test("telefone brasileiro precisa de DDD existente e de 10 ou 11 dígitos", () => {
		for (const numero of [
			"(83) 98765-4321",
			"83987654321",
			"(11) 3226-1188",
			"+55 (55) 99999-0000",
			"+558332261188",
			"5583987654321",
		])
			expect(telefoneValido(numero), numero).toBe(true);
		for (const numero of [
			"(00) 00000-0000",
			"(20) 98765-4321",
			"(83) 9876-543",
			"+5583987654321999",
			"+550083987654",
			"98765-4321",
		])
			expect(telefoneValido(numero), numero).toBe(false);
	});

	test("telefone de outro país é aceito", () => {
		for (const numero of ["+1 202 555 0100", "+351912345678", "+44 20 7946 0958"])
			expect(telefoneValido(numero), numero).toBe(true);
		expect(telefoneValido("+1234")).toBe(false);
	});

	test("CEP tem oito dígitos", () => {
		for (const cep of ["58000-000", "58.000-000", "58000000"])
			expect(cepValido(cep), cep).toBe(true);
		for (const cep of ["123", "5800000", "580000000", "58000-00A"])
			expect(cepValido(cep), cep).toBe(false);
	});
});

describe("o que um cadastro recusa", () => {
	test("aponta cada campo, e o telefone pela posição", () => {
		expect(
			Object.keys(
				errosDeIdentificadores({
					cpf: "111.111.111-11",
					cnpj: "11.222.333/0001-80",
					cep: "123",
					telefones: ["(83) 98765-4321", "", "(00) 00000-0000"],
				}),
			).sort(),
		).toEqual(["cep", "cnpj", "cpf", "telefone2"]);
		expect(errosDeIdentificadores({ cpf: "", cnpj: null, telefones: [] })).toEqual({});
	});

	test("o que já estava gravado passa, mesmo inválido; máscara não é mudança", () => {
		const gravado = {
			cpf: "11111111111",
			cnpj: "11222333000180",
			cep: "123",
			telefones: ["(00) 0000-0000", "+5583999"],
		};
		expect(
			errosDeIdentificadores(
				{
					cpf: "111.111.111-11",
					cnpj: "11.222.333/0001-80",
					cep: "12-3",
					// Trocados de lugar e reescritos como o formulário os envia.
					telefones: ["+5583999", "+550000000000"],
				},
				gravado,
			),
		).toEqual({});
		expect(
			Object.keys(
				errosDeIdentificadores(
					{ cpf: "222.222.222-22", cep: "124", telefones: ["(00) 0000-0001"] },
					gravado,
				),
			).sort(),
		).toEqual(["cep", "cpf", "telefone0"]);
		// Um número de outro país com os mesmos dígitos é outro número.
		expect(
			errosDeIdentificadores({ telefones: ["+1234"] }, { telefones: ["1234"] }),
		).toHaveProperty("telefone0");
	});
});
