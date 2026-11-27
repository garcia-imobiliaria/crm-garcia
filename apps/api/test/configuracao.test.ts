import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

import { describe, expect, test } from "vitest";

import { confiancaProxy, origensCors, problemasDeConfiguracao } from "../src/configuracao";

const segredo = "x".repeat(32);

/** Ambiente de produção completo e válido; cada teste remove ou troca uma variável. */
const producao = {
	NODE_ENV: "production",
	JWT_SECRET: segredo,
	DB_HOST: "db",
	DB_USER: "crm",
	DB_PASSWORD: "senha-forte",
	DB_NAME: "crm_imobiliario",
	WEB_APP_URL: "https://crm.garciaimoveis.com.br",
	CORS_ORIGINS: "https://crm.garciaimoveis.com.br",
	TRUST_PROXY: "1",
};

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

describe("problemasDeConfiguracao", () => {
	test("na Vercel o armazenamento precisa ser S3, com bucket e chaves", () => {
		const comS3 = {
			ARMAZENAMENTO: "s3",
			ARMAZENAMENTO_PREFIXO: "preview/feat-x",
			S3_ENDPOINT: "https://conta.r2.cloudflarestorage.com",
			S3_BUCKET: "crm-garcia-dev",
			S3_ACCESS_KEY_ID: "chave",
			S3_SECRET_ACCESS_KEY: "segredo",
		};
		expect(problemasDeConfiguracao({ ...producao, VERCEL: "1", ...comS3 })).toEqual([]);
		expect(problemasDeConfiguracao({ ...producao, VERCEL: "1" })).toEqual([
			"Na Vercel o disco não guarda arquivos: configure ARMAZENAMENTO=s3 e as variáveis S3_*.",
		]);
		const { S3_BUCKET: _bucket, S3_SECRET_ACCESS_KEY: _segredo, ...incompleto } = comS3;
		expect(problemasDeConfiguracao({ ...producao, VERCEL: "1", ...incompleto })).toEqual([
			"ARMAZENAMENTO=s3 precisa de S3_BUCKET, S3_SECRET_ACCESS_KEY.",
		]);
		// Fora da produção vale o mesmo: o armazenamento quebrado só apareceria no primeiro envio.
		expect(problemasDeConfiguracao({ JWT_SECRET: segredo, ...incompleto })).toHaveLength(1);
	});

	test("armazenamento, prefixo e limite inválidos bloqueiam", () => {
		expect(problemasDeConfiguracao({ ...producao, ARMAZENAMENTO: "ftp" })).toEqual([
			"ARMAZENAMENTO deve ser disco ou s3 (recebido: ftp).",
		]);
		expect(problemasDeConfiguracao({ ...producao, ARMAZENAMENTO_PREFIXO: "../fora" })).toEqual([
			"ARMAZENAMENTO_PREFIXO inválido (../fora): use segmentos minúsculos separados por /, como staging ou preview/feat-x.",
		]);
		expect(problemasDeConfiguracao({ ...producao, ARMAZENAMENTO_LIMITE: "8GB" })).toEqual([
			"ARMAZENAMENTO_LIMITE deve ser um número de bytes maior que zero (recebido: 8GB).",
		]);
		expect(
			problemasDeConfiguracao({
				...producao,
				ARMAZENAMENTO: "disco",
				ARMAZENAMENTO_PREFIXO: "local",
				ARMAZENAMENTO_LIMITE: "1000",
			}),
		).toEqual([]);
	});

	test("produção completa não tem problemas", () => {
		expect(problemasDeConfiguracao(producao)).toEqual([]);
		const {
			DB_HOST: _host,
			DB_USER: _usuario,
			DB_PASSWORD: _senha,
			DB_NAME: _banco,
			...comUrl
		} = producao;
		expect(problemasDeConfiguracao({ ...comUrl, DATABASE_URL: "postgres://crm:s@db/crm" })).toEqual(
			[],
		);
		expect(
			problemasDeConfiguracao({ ...producao, TRUST_PROXY: "loopback, 172.18.0.0/16" }),
		).toEqual([]);
	});

	test("JWT_SECRET curto ou ausente bloqueia em qualquer ambiente", () => {
		for (const NODE_ENV of ["production", "development", undefined]) {
			const { JWT_SECRET: _segredo, ...sem } = producao;
			expect(problemasDeConfiguracao({ ...sem, NODE_ENV })).toEqual([
				"Configure JWT_SECRET com pelo menos 32 bytes.",
			]);
			expect(problemasDeConfiguracao({ ...producao, NODE_ENV, JWT_SECRET: "curto" })).toHaveLength(
				1,
			);
		}
		// 32 bytes, não 32 caracteres.
		expect(problemasDeConfiguracao({ ...producao, JWT_SECRET: "é".repeat(16) })).toEqual([]);
	});

	test("produção exige o banco configurado", () => {
		const { DB_PASSWORD: _senha, DB_HOST: _host, ...semSenha } = producao;
		expect(problemasDeConfiguracao(semSenha)).toEqual([
			"Configure DATABASE_URL ou DB_HOST, DB_USER, DB_PASSWORD e DB_NAME (faltando: DB_HOST, DB_PASSWORD).",
		]);
		expect(problemasDeConfiguracao({ ...producao, DB_NAME: " " })).toHaveLength(1);
	});

	test("produção exige WEB_APP_URL em HTTPS", () => {
		for (const WEB_APP_URL of [
			undefined,
			"",
			"http://crm.garciaimoveis.com.br",
			"crm.garciaimoveis.com.br",
		])
			expect(problemasDeConfiguracao({ ...producao, WEB_APP_URL })).toEqual([
				"WEB_APP_URL deve ser o endereço HTTPS do painel (ex.: https://crm.garciaimoveis.com.br).",
			]);
	});

	test("produção exige CORS_ORIGINS com origens HTTPS", () => {
		for (const CORS_ORIGINS of [undefined, "", " , "])
			expect(problemasDeConfiguracao({ ...producao, CORS_ORIGINS })).toEqual([
				"Configure CORS_ORIGINS com as origens HTTPS autorizadas, separadas por vírgula.",
			]);
		for (const CORS_ORIGINS of [
			"http://crm.garciaimoveis.com.br",
			"https://crm.garciaimoveis.com.br/painel",
			"https://crm.garciaimoveis.com.br,*",
		])
			expect(problemasDeConfiguracao({ ...producao, CORS_ORIGINS })).toHaveLength(1);
	});

	test("produção exige TRUST_PROXY", () => {
		expect(problemasDeConfiguracao({ ...producao, TRUST_PROXY: undefined })).toEqual([
			"Configure TRUST_PROXY com os saltos ou endereços dos proxies à frente da API (ex.: 1).",
		]);
	});

	test("TRUST_PROXY inválido bloqueia em qualquer ambiente", () => {
		for (const NODE_ENV of ["production", "development"])
			expect(problemasDeConfiguracao({ ...producao, NODE_ENV, TRUST_PROXY: "true" })).toEqual([
				expect.stringMatching(/^TRUST_PROXY/),
			]);
	});

	test("fora de produção só exige o segredo", () => {
		expect(problemasDeConfiguracao({ JWT_SECRET: segredo })).toEqual([]);
		expect(problemasDeConfiguracao({ JWT_SECRET: segredo, NODE_ENV: "test" })).toEqual([]);
	});

	test("lista todos os problemas de uma vez", () => {
		expect(problemasDeConfiguracao({ NODE_ENV: "production" })).toHaveLength(5);
	});
});

describe("início da API", () => {
	const servidor = path.resolve(import.meta.dirname, "../src/server.ts");

	/**
	 * Inicia `server.ts` num diretório sem `.env`, só com as variáveis dadas.
	 *
	 * @param env - Ambiente do processo.
	 *
	 * @returns Código de saída e saída de erro.
	 */
	function iniciar(env: Record<string, string>) {
		const resultado = spawnSync(process.execPath, [servidor], {
			cwd: os.tmpdir(),
			env: { PATH: process.env.PATH ?? "", ...env },
			encoding: "utf8",
			timeout: 20_000,
		});
		return { codigo: resultado.status, erro: resultado.stderr };
	}

	test("recusa produção insegura com mensagem clara", () => {
		const { codigo, erro } = iniciar({ NODE_ENV: "production", JWT_SECRET: segredo });
		expect(codigo).toBe(1);
		expect(erro).toContain("A API não pode iniciar");
		expect(erro).toContain("WEB_APP_URL deve ser o endereço HTTPS");
		expect(erro).toContain("CORS_ORIGINS");
		expect(erro).toContain("DATABASE_URL");
		expect(erro).toContain("TRUST_PROXY");
		expect(erro).not.toMatch(/\bat \S+:\d+/);
	});

	test("recusa JWT_SECRET curto fora de produção", () => {
		const { codigo, erro } = iniciar({ NODE_ENV: "development", JWT_SECRET: "curto" });
		expect(codigo).toBe(1);
		expect(erro).toContain("JWT_SECRET");
	});
});
