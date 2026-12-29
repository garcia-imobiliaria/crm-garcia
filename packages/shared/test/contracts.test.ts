import { describe, expect, test } from "vitest";

import {
	closingInput,
	contactInput,
	contactListItem,
	createUserInput,
	loginInput,
	photoOrderInput,
	propertyInput,
	propertyOwnersInput,
	resetPasswordInput,
	reviewInput,
} from "../src";

describe("login and password contracts", () => {
	test("accepts a login body and rejects an invalid e-mail", () => {
		expect(loginInput.parse({ email: "corretor@teste.example", senha: "x" }).email).toBe(
			"corretor@teste.example",
		);
		expect(loginInput.safeParse({ email: "nao-e-email", senha: "x" }).success).toBe(false);
	});

	test("reset token must be 64 lowercase hex characters", () => {
		const senha = "Senha-nova-123";
		expect(resetPasswordInput.safeParse({ token: "a".repeat(64), senha }).success).toBe(true);
		expect(resetPasswordInput.safeParse({ token: "A".repeat(64), senha }).success).toBe(false);
		expect(resetPasswordInput.safeParse({ token: "a".repeat(63), senha }).success).toBe(false);
	});
});

describe("user contracts", () => {
	test("drops a password, since the person creates their own, and accepts a missing role", () => {
		const convite = { nome: "Ana Lima", email: "ana@example.com" };
		expect(createUserInput.parse({ ...convite, senha: "12345678" })).toEqual(convite);
		expect(createUserInput.safeParse({ ...convite, perfil: "root" }).success).toBe(false);
	});
});

describe("property contracts", () => {
	test("rejects unknown fields, the same as the API", () => {
		expect(propertyInput.safeParse({ titulo: "Casa", campo_inexistente: 1 }).success).toBe(false);
	});

	test("limits free text to the database rules", () => {
		expect(propertyInput.safeParse({ titulo: "x".repeat(101) }).success).toBe(false);
		expect(propertyInput.safeParse({ estado: "PB", titulo: "Casa" }).success).toBe(true);
	});

	test("owners are distinct contacts whose positive shares add up to 100", () => {
		const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
		const outro = "1f8fad5b-d9cb-469f-a165-70867728950e";
		const aceita = (proprietarios: unknown) => propertyInput.safeParse({ proprietarios }).success;
		expect(aceita([{ id, percentual: 0 }])).toBe(false);
		expect(aceita([{ id, percentual: 50 }])).toBe(false);
		expect(aceita([{ id, percentual: 33.333 }])).toBe(false);
		expect(
			aceita([
				{ id, percentual: 50 },
				{ id, percentual: 50 },
			]),
		).toBe(false);
		expect(
			aceita([
				{ id, percentual: 66.67 },
				{ id: outro, percentual: 33.33 },
			]),
		).toBe(true);
		expect(aceita([])).toBe(true);
	});

	test("lot area, stage and owners have one source, outside the complementary data", () => {
		const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
		expect(
			propertyInput.safeParse({ area_terreno: 350.5, situacao: "em_construcao" }).success,
		).toBe(true);
		expect(propertyInput.safeParse({ area_terreno: 10.555 }).success).toBe(false);
		for (const situacao of ["projeto", "construcao"])
			expect(propertyInput.safeParse({ situacao }).success).toBe(false);
		for (const dados_complementares of [
			{ area_terreno: 300 },
			{ etapa: "pronto" },
			{ proprietarios: [{ id, percentual: 100 }] },
			{ proprietario_id: id },
		])
			expect(propertyInput.safeParse({ dados_complementares }).success).toBe(false);
	});
});

describe("contact contracts", () => {
	test("document limits match the API (CPF 20, RG 30)", () => {
		expect(contactInput.safeParse({ nome: "Ana", cpf: "x".repeat(20) }).success).toBe(true);
		expect(contactInput.safeParse({ nome: "Ana", cpf: "x".repeat(21) }).success).toBe(false);
		expect(contactInput.safeParse({ nome: "Ana", rg: "x".repeat(30) }).success).toBe(true);
	});

	test("derived roles include a property link as interessado", () => {
		const item = {
			id: "7d0f3f5e-8c1a-4c2b-9a39-3f4f6f1d2b10",
			nome: "Ana",
			email: null,
			telefone: null,
			tipo_pessoa: "fisica",
			criado_em: "2026-10-13T12:00:00.000Z",
			papeis: ["interessado"],
			conflitos: [],
			tem_foto: false,
			possui_conjuge: false,
		};
		expect(contactListItem.safeParse(item).success).toBe(true);
		expect(contactListItem.safeParse({ ...item, papeis: ["desconhecido"] }).success).toBe(false);
	});
});

describe("workflow contracts", () => {
	test("review decisions are approve or deny, and denying needs a reason", () => {
		expect(reviewInput.safeParse({ decisao: "aprovar" }).success).toBe(true);
		expect(reviewInput.parse({ decisao: "negar", motivo: "  Valor errado. " })).toEqual({
			decisao: "negar",
			motivo: "Valor errado.",
		});
		for (const motivo of [undefined, "", "   ", "a".repeat(2001)])
			expect(reviewInput.safeParse({ decisao: "negar", motivo }).success).toBe(false);
		expect(reviewInput.safeParse({ decisao: "recusar", motivo: "x" }).success).toBe(false);
	});

	test("closings only for sale or rent", () => {
		const base = {
			modalidade: "venda",
			data_evento: "2026-10-09",
			valor: 450000,
			atualizado_em: "2026-10-09T12:00:00-03:00",
		};
		expect(closingInput.safeParse(base).success).toBe(true);
		expect(closingInput.safeParse({ ...base, modalidade: "temporada" }).success).toBe(false);
		expect(closingInput.safeParse({ ...base, valor: 0 }).success).toBe(false);
	});

	test("gallery order is non-empty and capped at 60", () => {
		const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
		expect(photoOrderInput.safeParse({ ids: [] }).success).toBe(false);
		expect(photoOrderInput.safeParse({ ids: [id] }).success).toBe(true);
		expect(photoOrderInput.safeParse({ ids: Array(61).fill(id) }).success).toBe(false);
	});
});

describe("property owners contract", () => {
	const primeiro = "0f8fad5b-d9cb-469f-a165-70867728950e";
	const segundo = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";

	test("accepts no owners, or distinct owners whose shares add up to 100", () => {
		expect(propertyOwnersInput.safeParse([]).success).toBe(true);
		expect(
			propertyOwnersInput.safeParse([
				{ id: primeiro, percentual: 60.5 },
				{ id: segundo, percentual: 39.5 },
			]).success,
		).toBe(true);
	});

	test("rejects the same owner twice with the repeated-owner message", () => {
		const resultado = propertyOwnersInput.safeParse([
			{ id: primeiro, percentual: 50 },
			{ id: primeiro, percentual: 50 },
		]);
		expect(resultado.success).toBe(false);
		expect(resultado.error?.issues.map((problema) => problema.message)).toEqual([
			"Cada proprietário aparece uma só vez.",
		]);
	});

	test("rejects shares that do not add up to 100 with the sum message", () => {
		const resultado = propertyOwnersInput.safeParse([
			{ id: primeiro, percentual: 50 },
			{ id: segundo, percentual: 40 },
		]);
		expect(resultado.success).toBe(false);
		expect(resultado.error?.issues.map((problema) => problema.message)).toEqual([
			"As participações dos proprietários devem somar 100%.",
		]);
	});
});
