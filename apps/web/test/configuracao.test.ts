import { describe, expect, test } from "vitest";

import {
	cabecalhosDaApi,
	cabecalhosDeIndexacao,
	cabecalhosDeSeguranca,
	problemasDoPainel,
} from "../lib/configuracao";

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

describe("cabecalhosDeSeguranca", () => {
	const PAGINAS = "/((?!api/|flags/).*)";
	const regraDe = (source: string, env = {}) => {
		const regra = cabecalhosDeSeguranca(env).find((item) => item.source === source);
		return new Map(regra?.headers.map(({ key, value }) => [key, value]));
	};
	const aplicada = (env = {}) => regraDe(PAGINAS, env).get("Content-Security-Policy") ?? "";

	test("nenhum site mostra o painel numa moldura; o site público só se mostra em si mesmo", () => {
		expect(aplicada()).toMatch(/; frame-ancestors 'none'$/);
		expect(regraDe("/site/:path*").get("Content-Security-Policy")).toMatch(
			/; frame-ancestors 'self'$/,
		);
	});

	test("a regra do site vem depois da geral, porque no Next a última vale", () => {
		expect(cabecalhosDeSeguranca({}).map(({ source }) => source)).toEqual([
			PAGINAS,
			"/site/:path*",
		]);
	});

	test("desliga o que o sistema não usa e deixa compartilhar e copiar", () => {
		const permissoes = regraDe(PAGINAS).get("Permissions-Policy");
		expect(permissoes).toBe("camera=(), geolocation=(), microphone=(), payment=(), usb=()");
	});

	test("a política completa vale no painel e no site, e não envia relatos a ninguém", () => {
		const semMoldura = (politica = "") => politica.replace(/; frame-ancestors '\w+'$/, "");
		expect(semMoldura(regraDe("/site/:path*").get("Content-Security-Policy"))).toBe(
			semMoldura(aplicada()),
		);
		for (const { headers } of cabecalhosDeSeguranca({}))
			expect(headers.map(({ key }) => key)).not.toContain("Content-Security-Policy-Report-Only");
		expect(aplicada()).toContain("default-src 'self'");
		expect(aplicada()).toContain("object-src 'none'");
		expect(aplicada()).not.toMatch(/report-(uri|to)/);
	});

	test("libera o Google Maps e a busca de CEP", () => {
		expect(aplicada()).toMatch(/script-src [^;]*https:\/\/\*\.googleapis\.com/);
		expect(aplicada()).toMatch(/connect-src [^;]*https:\/\/viacep\.com\.br/);
	});

	test("libera o Sentry só quando ele está configurado, sem expor a chave", () => {
		const com = aplicada({ NEXT_PUBLIC_SENTRY_DSN: "https://chave@o1.ingest.us.sentry.io/2" });
		expect(com).toMatch(/connect-src [^;]*https:\/\/o1\.ingest\.us\.sentry\.io/);
		expect(com).not.toContain("chave");
		expect(aplicada()).not.toContain("sentry");
	});
});
