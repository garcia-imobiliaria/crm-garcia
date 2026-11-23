import { describe, expect, test } from "vitest";

import { cabecalhosDaApi, cabecalhosDeIndexacao, problemasDoPainel } from "../lib/configuracao";

/** Ambiente de produção completo e válido; cada teste remove ou troca uma variável. */
const producao = {
	NODE_ENV: "production",
	API_URL: "http://api:3000",
	APP_ORIGIN: "https://crm.garciaimoveis.com.br",
};

describe("problemasDoPainel", () => {
	test("produção completa não tem problemas", () => {
		expect(problemasDoPainel(producao)).toEqual([]);
	});

	test("produção exige API_URL", () => {
		for (const API_URL of [undefined, "", " ", "api:3000", "ftp://api"])
			expect(problemasDoPainel({ ...producao, API_URL })).toEqual([
				"Configure API_URL com o endereço interno da API (ex.: http://api:3000).",
			]);
	});

	test("produção exige APP_ORIGIN como origem exata", () => {
		for (const APP_ORIGIN of [
			undefined,
			"",
			"crm.garciaimoveis.com.br",
			"https://crm.garciaimoveis.com.br/",
			"https://crm.garciaimoveis.com.br/painel",
		])
			expect(problemasDoPainel({ ...producao, APP_ORIGIN })).toEqual([
				"Configure APP_ORIGIN com a origem pública exata do painel (ex.: https://crm.garciaimoveis.com.br).",
			]);
	});

	test("lista todos os problemas de uma vez", () => {
		expect(problemasDoPainel({ NODE_ENV: "production" })).toHaveLength(2);
	});

	test("fora de produção usa os padrões locais", () => {
		expect(problemasDoPainel({})).toEqual([]);
		expect(problemasDoPainel({ NODE_ENV: "development" })).toEqual([]);
	});
});

describe("cabecalhosDaApi", () => {
	test("sem segredo de proteção, não envia cabeçalho extra", () => {
		expect(cabecalhosDaApi({})).toEqual({});
		expect(cabecalhosDaApi({ API_PROTECTION_BYPASS: " " })).toEqual({});
	});

	test("com segredo, envia o cabeçalho que libera a API protegida na Vercel", () => {
		expect(cabecalhosDaApi({ API_PROTECTION_BYPASS: "segredo-da-api" })).toEqual({
			"x-vercel-protection-bypass": "segredo-da-api",
		});
	});
});

describe("cabecalhosDeIndexacao", () => {
	test("fora da Vercel, buscadores podem indexar", () => {
		expect(cabecalhosDeIndexacao({})).toEqual([]);
	});

	test("na Vercel (prévias e homologação), nenhuma página é indexada", () => {
		expect(cabecalhosDeIndexacao({ VERCEL: "1" })).toEqual([
			{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
		]);
	});
});
