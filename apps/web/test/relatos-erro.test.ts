import { describe, expect, test } from "vitest";

import { limparEvento, limparTexto, opcoesDeRelato } from "../lib/relatos-erro";

const DSN = "https://chave@o123.ingest.sentry.io/456";

describe("opcoesDeRelato", () => {
	test("sem DSN, nada é relatado", () => {
		for (const NEXT_PUBLIC_SENTRY_DSN of [undefined, "", "  "])
			expect(opcoesDeRelato({ NEXT_PUBLIC_SENTRY_DSN, CRM_VERSAO: "0.3.0" })).toBeNull();
	});

	test("com DSN, relata com a versão do CRM", () => {
		expect(opcoesDeRelato({ NEXT_PUBLIC_SENTRY_DSN: ` ${DSN} `, CRM_VERSAO: "0.3.0" })).toEqual({
			dsn: DSN,
			release: "0.3.0",
			environment: "producao",
		});
	});

	test("na Vercel (prévias e staging), nada é relatado mesmo com DSN", () => {
		expect(
			opcoesDeRelato({ NEXT_PUBLIC_SENTRY_DSN: DSN, CRM_VERSAO: "0.3.0", VERCEL: "1" }),
		).toBeNull();
	});
});

describe("limparTexto", () => {
	test.each([
		["CPF com pontos", "Falha no contato 123.456.789-09", "Falha no contato [removido]"],
		["CPF só dígitos", "cpf=12345678909 inválido", "cpf=[removido] inválido"],
		["CNPJ", "empresa 12.345.678/0001-95 duplicada", "empresa [removido] duplicada"],
		["CNPJ só dígitos", "cnpj 12345678000195", "cnpj [removido]"],
		["e-mail", "Conta maria.silva+crm@exemplo.com.br já existe", "Conta [removido] já existe"],
		["celular com DDD", "Telefone (11) 98765-4321 repetido", "Telefone [removido] repetido"],
		["celular internacional", "tel +55 11 98765-4321", "tel [removido]"],
		["fixo sem DDD", "ramal 3456-7890", "ramal [removido]"],
	])("remove %s", (_caso, texto, esperado) => {
		expect(limparTexto(texto)).toBe(esperado);
	});

	test("mantém ids, versões, datas e valores", () => {
		const texto =
			"Contrato 3f2b8c4e-1a2b-4c3d-9e8f-123456789abc, v0.3.0, 2026-12-23, R$ 1.250.000,00, status 500";
		expect(limparTexto(texto)).toBe(texto);
	});
});

describe("limparEvento", () => {
	test("um erro com CPF e telefone chega ao Sentry sem eles", () => {
		const evento = {
			message: "Erro ao salvar 123.456.789-09",
			exception: {
				values: [{ type: "Error", value: "Telefone (11) 98765-4321 já cadastrado" }],
			},
			breadcrumbs: [{ category: "fetch", message: "PUT /api/contatos?cpf=12345678909" }],
			request: {
				url: "https://crm.garciaimoveis.com.br/contatos?busca=maria@exemplo.com",
				query_string: "busca=maria@exemplo.com",
				cookies: { crm_sessao: "segredo" },
				data: { nome: "Maria", cpf: "123.456.789-09" },
				headers: { "User-Agent": "Firefox", "Cookie": "crm_sessao=segredo" },
			},
			user: { ip_address: "203.0.113.7", email: "maria@exemplo.com" },
			extra: { lista: ["ok", "contato (21) 2345-6789"] },
		};

		const limpo = limparEvento(evento);
		const texto = JSON.stringify(limpo);

		for (const dado of [
			"123.456.789-09",
			"12345678909",
			"98765-4321",
			"2345-6789",
			"maria@exemplo.com",
			"segredo",
			"203.0.113.7",
			"Maria",
		])
			expect(texto).not.toContain(dado);
		expect(limpo.message).toBe("Erro ao salvar [removido]");
		expect(limpo.exception.values[0]?.type).toBe("Error");
		expect(limpo.request.headers).toEqual({ "User-Agent": "Firefox" });
		expect(limpo).not.toHaveProperty("user");
		expect(limpo.request).not.toHaveProperty("cookies");
		expect(limpo.request).not.toHaveProperty("data");
	});

	test("não altera o evento original", () => {
		const evento = { message: "cpf 123.456.789-09" };
		limparEvento(evento);
		expect(evento.message).toBe("cpf 123.456.789-09");
	});
});
