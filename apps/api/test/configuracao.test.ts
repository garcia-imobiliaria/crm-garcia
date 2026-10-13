import { describe, expect, test } from "vitest";
import { confiancaProxy, origensCors } from "../src/configuracao";

describe("confiancaProxy", () => {
	test("sem valor não confia em proxy nenhum", () => {
		expect(confiancaProxy(undefined)).toBe(false);
		expect(confiancaProxy(" ")).toBe(false);
	});

	test("aceita contagem de saltos", () => {
		expect(confiancaProxy("1")).toBe(1);
		expect(confiancaProxy(" 2 ")).toBe(2);
	});

	test("aceita lista de endereços, sub-redes e nomes do Express", () => {
		expect(confiancaProxy("loopback, 172.18.0.0/16,10.0.0.5, fd00::/8, ::1")).toEqual([
			"loopback",
			"172.18.0.0/16",
			"10.0.0.5",
			"fd00::/8",
			"::1",
		]);
		expect(confiancaProxy("uniquelocal")).toEqual(["uniquelocal"]);
	});

	test.each([
		"true",
		"TRUE",
		"false",
		"0",
		"-1",
		"1.5",
		"*",
		"localhost",
		"10.0.0.0/33",
		"::1/129",
		"loopback,",
		"1, loopback",
	])("recusa %j", (valor) => {
		expect(() => confiancaProxy(valor)).toThrow(/TRUST_PROXY/);
	});
});

describe("origensCors", () => {
	test("separa por vírgula e ignora entradas vazias", () => {
		expect(origensCors(" https://a.example , ,https://b.example,")).toEqual([
			"https://a.example",
			"https://b.example",
		]);
	});

	test("usa o painel local quando vazio", () => {
		expect(origensCors(undefined)).toEqual(["http://localhost:3001"]);
		expect(origensCors(" , ")).toEqual(["http://localhost:3001"]);
	});
});

