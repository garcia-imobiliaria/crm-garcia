import { expect, test } from "vitest";

import { assinaturas, concordancia } from "../../src/contratos/participantesContrato";
import { cpf, qualificar } from "../../src/contratos/qualificacaoContrato";
import { pessoa } from "../apoio/contratos";

test("papéis concordam em gênero e número com os participantes, sem inferir pelo nome", () => {
	const ana = pessoa("Ana", "99122233344"),
		bruno = { ...pessoa("Bruno", "99222233344"), tratamento: "masculino" as const };
	expect(concordancia("locador", [ana])).toMatchObject({
		termo: "locadora",
		artigo: "a",
		de: "da",
	});
	expect(concordancia("locador", [ana, bruno])).toMatchObject({ termo: "locadores", a: "aos" });
	expect(concordancia("locatario", [ana, ana])).toMatchObject({ termo: "locatárias", a: "às" });
	expect(concordancia("fiador", [bruno]).termo).toBe("fiador");
	expect(() => concordancia("locador", [{ ...ana, tratamento: "" }])).toThrow(/tratamento/);
	expect(() => concordancia("locador", [])).toThrow();
});

test("assinaturas: titular e cônjuge lado a lado, com documento formatado", () => {
	const ana = { ...pessoa("Ana", "99122233344"), conjuge: pessoa("Carla", "99322233344") };
	const empresa = {
		...pessoa("Empresa", ""),
		tipo_pessoa: "juridica" as const,
		cnpj: "12.345.678/0001-90",
	};
	expect(assinaturas("locatario", [ana, empresa])).toEqual([
		[
			{ nome: "Ana", papel: "Locatária", documento: "CPF: 991.222.333-44" },
			{ nome: "Carla", papel: "Cônjuge", documento: "CPF: 993.222.333-44" },
		],
		[{ nome: "Empresa", papel: "Locatária", documento: "CNPJ: 12.345.678/0001-90" }],
	]);
});

test("qualificação usa documento formatado e dados únicos com preferência pelo titular", () => {
	const titular = {
		...pessoa("Pessoa Principal", "12345678901"),
		tratamento: "masculino" as const,
		rg: "123456",
		orgao_expedidor: "SSP/PB",
		nacionalidade: "Brasileiro",
		estado_civil: "casado",
		profissao: "Engenheiro",
		endereco: "Rua Principal",
		telefone: "(83) 99999-0001 / (83) 99999-0002",
		email: "principal@example.com;outro@example.com",
		conjuge: {
			...pessoa("Pessoa Cônjuge", "23456789012"),
			endereco: "Rua Cônjuge",
			telefone: "(83) 99999-0003",
			email: "conjuge@example.com",
		},
	};
	const texto = qualificar(titular);
	expect(texto).toMatch(/brasileiro, casado, engenheiro/);
	expect(texto).toMatch(/RG nº 123456 SSP\/PB e CPF nº 123\.456\.789-01/);
	expect(texto).toContain("e sua cônjuge Pessoa Cônjuge");
	expect(texto).toContain("residentes e domiciliados à Rua Principal");
	for (const removido of [
		"Rua Cônjuge",
		"99999-0002",
		"99999-0003",
		"outro@example.com",
		"conjuge@example.com",
	])
		expect(texto).not.toContain(removido);
	const fallback = qualificar({ ...titular, endereco: "", telefone: "", email: "" });
	for (const esperado of ["Rua Cônjuge", "99999-0003", "conjuge@example.com"])
		expect(fallback).toContain(esperado);
	// RG e órgão opcionais: sem RG, o órgão não aparece.
	expect(qualificar({ ...pessoa("Pessoa", "99122233344"), orgao_expedidor: "SSP/PB" })).not.toMatch(
		/SSP|RG nº/,
	);
	expect(cpf("99122233344")).toBe("991.222.333-44");
});
