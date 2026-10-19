import { expect, test } from "vitest";

import { configuracaoConexao, opcoesPool } from "../src/conexao";

test("sem variáveis, conecta ao PostgreSQL local do docker compose", () => {
	expect(configuracaoConexao({})).toEqual({
		host: "localhost",
		port: 5432,
		user: "postgres",
		password: "",
		database: "crm_imobiliario",
		ssl: false,
	});
});

test("DATABASE_URL tem prioridade sobre as variáveis separadas", () => {
	expect(
		configuracaoConexao({ DATABASE_URL: "postgres://u:s@h/b", DB_HOST: "outro", DB_NAME: "x" }),
	).toEqual({ url: "postgres://u:s@h/b" });
});

test("DB_SSL liga TLS verificado, com a CA quando informada", () => {
	expect(
		configuracaoConexao({ DB_HOST: "banco", DB_PORT: "6543", DB_SSL: "true", DB_SSL_CA: "a\\nb" }),
	).toMatchObject({ host: "banco", port: 6543, ssl: { rejectUnauthorized: true, ca: "a\nb" } });
});

test("o banco pode ser trocado sem mexer no resto (testes usam um banco por execução)", () => {
	expect(configuracaoConexao({ DB_NAME: "crm_imobiliario" }, "crm_teste_abc")).toMatchObject({
		database: "crm_teste_abc",
	});
	expect(configuracaoConexao({ DATABASE_URL: "postgres://u:s@h/b?x=1" }, "crm_teste_abc")).toEqual({
		url: "postgres://u:s@h/crm_teste_abc?x=1",
	});
});

test("as opções do pool acrescentam os limites de conexão e de consulta", () => {
	expect(opcoesPool({ DATABASE_URL: "postgres://u:s@h/b" })).toMatchObject({
		connectionString: "postgres://u:s@h/b",
		max: 10,
		statement_timeout: 15000,
	});
	expect(opcoesPool({})).toMatchObject({ host: "localhost", database: "crm_imobiliario" });
});
