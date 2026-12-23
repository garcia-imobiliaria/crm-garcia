import { inflateSync } from "node:zlib";

import { describe, expect, test } from "vitest";

import {
	archiveEventInput,
	contactInput,
	createUserInput,
	PERFIS,
	propertyInput,
} from "@crm/shared";

import {
	buildArchiveEvent,
	buildContact,
	buildDocumentPdf,
	buildProperty,
	buildUser,
	cnpj,
	cpf,
	isValidCnpj,
	isValidCpf,
	phone,
	png,
	postalCode,
	reseed,
} from "../src";

const SEEDS = Array.from({ length: 200 }, (_, index) => index + 1);

describe("builders produce data the API accepts", () => {
	test("properties pass the shared contract and follow the purpose-price rules", () => {
		for (const seed of SEEDS) {
			reseed(seed);
			const property = buildProperty();
			expect(propertyInput.safeParse(property).success, `seed ${String(seed)}`).toBe(true);
			const purposes = (property.finalidade ?? "").split("_");
			for (const [purpose, field] of [
				["venda", "valor_venda"],
				["aluguel", "valor_aluguel"],
				["temporada", "valor_temporada"],
			] as const) {
				const value = property[field];
				if (purposes.includes(purpose)) expect(value).toBeGreaterThan(0);
				else expect(value).toBeUndefined();
				if (value !== undefined && value !== null) expect(Number(value.toFixed(2))).toBe(value);
			}
			expect(property.cep).toMatch(/^\d{8}$/);
			expect((property.latitude ?? 0) < 0 && (property.longitude ?? 0) < 0).toBe(true);
		}
	});

	test("contacts pass the contract and carry valid documents", () => {
		for (const seed of SEEDS) {
			reseed(seed);
			const contact = buildContact();
			expect(contactInput.safeParse(contact).success, `seed ${String(seed)}`).toBe(true);
			if (contact.tipo_pessoa === "juridica") expect(isValidCnpj(contact.cnpj ?? "")).toBe(true);
			else expect(isValidCpf(contact.cpf ?? "")).toBe(true);
			expect(contact.telefone).toMatch(/^[+()\d\s.-]{8,30}$/);
		}
	});

	test("a requested kind of person gets that kind's document, and a company a company name", () => {
		for (const seed of SEEDS) {
			reseed(seed);
			const empresa = buildContact({ tipo_pessoa: "juridica" });
			expect(isValidCnpj(empresa.cnpj ?? ""), `seed ${String(seed)}`).toBe(true);
			expect(empresa).not.toHaveProperty("cpf");
			reseed(seed);
			expect(empresa.nome).toBe(buildContact({ tipo_pessoa: "juridica" }).nome);
			const pessoa = buildContact({ tipo_pessoa: "fisica" });
			expect(isValidCpf(pessoa.cpf ?? ""), `seed ${String(seed)}`).toBe(true);
			expect(pessoa).not.toHaveProperty("cnpj");
		}
	});

	test("users pass the contract for every role", () => {
		for (const seed of SEEDS) {
			reseed(seed);
			for (const role of PERFIS)
				expect(createUserInput.safeParse(buildUser(role)).success, `${role} ${String(seed)}`).toBe(
					true,
				);
		}
	});

	test("archive events pass the contract", () => {
		for (const seed of SEEDS) {
			reseed(seed);
			expect(archiveEventInput.safeParse(buildArchiveEvent()).success, `seed ${String(seed)}`).toBe(
				true,
			);
		}
	});

	test("overrides replace generated fields", () => {
		expect(
			buildProperty({ titulo: "Fixo", finalidade: "venda", valor_venda: 100_000 }),
		).toMatchObject({
			titulo: "Fixo",
			finalidade: "venda",
			valor_venda: 100_000,
		});
	});
});

describe("generated documents", () => {
	test("CPF and CNPJ carry correct check digits and reject tampering", () => {
		reseed(7);
		for (let index = 0; index < 100; index++) {
			const person = cpf();
			const company = cnpj();
			expect(isValidCpf(person)).toBe(true);
			expect(isValidCnpj(company)).toBe(true);
			expect(isValidCpf(person.slice(0, 10) + String((Number(person[10]) + 1) % 10))).toBe(false);
			expect(isValidCnpj(company.slice(0, 13) + String((Number(company[13]) + 1) % 10))).toBe(
				false,
			);
		}
	});

	test("phone and postal code follow the written formats", () => {
		reseed(9);
		for (let index = 0; index < 50; index++) {
			expect(phone()).toMatch(/^\(\d{2}\) 9\d{4}-\d{4}$/);
			expect(postalCode()).toMatch(/^580\d{5}$/);
		}
	});

	test("the same seed gives the same data", () => {
		reseed(42);
		const first = [buildProperty(), buildContact(), cpf()];
		reseed(42);
		expect([buildProperty(), buildContact(), cpf()]).toEqual(first);
	});

	test("PDF starts with the signature the API checks", () => {
		expect(new TextDecoder().decode(buildDocumentPdf().subarray(0, 5))).toBe("%PDF-");
		expect(buildDocumentPdf()).not.toEqual(buildDocumentPdf());
	});
});

describe("generated images", () => {
	test("PNG has the signature, the requested size and decodable pixels", () => {
		const image = png({ width: 10, height: 6, rgb: [200, 10, 30] });
		expect([...image.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
		const view = new DataView(image.buffer, image.byteOffset);
		expect(view.getUint32(16)).toBe(10);
		expect(view.getUint32(20)).toBe(6);
		const dataLength = view.getUint32(33);
		const raw = inflateSync(image.subarray(41, 41 + dataLength));
		expect(raw.length).toBe(6 * (1 + 10 * 3));
		expect([...raw.subarray(1, 4)]).toEqual([200, 10, 30]);
	});
});
