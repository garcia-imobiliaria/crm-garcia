import { describe, expect, test } from "vitest";

import { failureEnvelope, loginConfigResponse } from "@crm/shared";
import { checked, parsed } from "@crm/testing";

import { como, stack } from "../support/stack";

describe("configuração pública do login", () => {
	test("é aberta e traz os links legais e a rota de recuperação", async () => {
		const resposta = await stack.anonymous().get("/api/login/config");
		const config = checked(resposta, 200, loginConfigResponse).dados;
		expect(config.termos).toBe("https://teste.example/termos");
		expect(config.privacidade).toBe("https://teste.example/privacidade");
		expect(config.versao).not.toBe("");
		const outra = checked(
			await stack.anonymous().get("/api/login/config"),
			200,
			loginConfigResponse,
		);
		expect(outra.dados.versao).toBe(config.versao);
		expect(config.pronto).toBe(true);
		expect(config.recuperacao).toBe("/esqueci-senha");
	});
});

describe("geocodificação", () => {
	const endereco = { endereco: "Avenida Epitácio Pessoa 1000, João Pessoa, PB" };

	test("exige sessão", async () => {
		expect((await stack.anonymous().post("/api/geocodificacao", endereco)).status).toBe(401);
	});

	test("é reservada a administrador, gerente e corretor", async () => {
		for (const perfil of ["marketing", "financeiro"] as const)
			expect((await como(perfil).post("/api/geocodificacao", endereco)).status).toBe(403);
	});

	test("rejeita endereço curto, ausente ou longo demais", async () => {
		for (const corpo of [
			{},
			{ endereco: "curto" },
			{ endereco: "x".repeat(601) },
			{ endereco: 42 },
		]) {
			const resposta = await como("corretor").post("/api/geocodificacao", corpo);
			expect(resposta.status, JSON.stringify(corpo)).toBe(400);
			parsed(resposta, failureEnvelope);
		}
	});

	// O sucesso depende do Google; os testes unitários cobrem a leitura da resposta do provedor.
	test("sem chave do provedor, devolve 503 em vez de chamar a rede", async () => {
		for (const perfil of ["administrador", "gerente", "corretor"] as const) {
			const resposta = await como(perfil).post("/api/geocodificacao", endereco);
			expect(resposta.status, perfil).toBe(503);
			parsed(resposta, failureEnvelope);
		}
	});
});

describe("sugestões de endereço", () => {
	const corpo = { texto: "Avenida Epitácio Pessoa, 1000", sessao: "sessao-teste-123" };

	test("exigem sessão e são reservadas a administrador, gerente e corretor", async () => {
		expect((await stack.anonymous().post("/api/enderecos/sugestoes", corpo)).status).toBe(401);
		for (const perfil of ["marketing", "financeiro"] as const)
			expect((await como(perfil).post("/api/enderecos/sugestoes", corpo)).status, perfil).toBe(403);
	});

	test("rejeitam busca curta, sessão inválida ou lugar inválido", async () => {
		for (const invalido of [
			{},
			{ texto: "Rua" },
			{ texto: "x".repeat(301), sessao: corpo.sessao },
			{ texto: corpo.texto, sessao: "curta" },
			{ placeId: "a/b", sessao: corpo.sessao },
			{ placeId: 42, sessao: corpo.sessao },
		]) {
			const resposta = await como("corretor").post("/api/enderecos/sugestoes", invalido);
			expect(resposta.status, JSON.stringify(invalido)).toBe(400);
			parsed(resposta, failureEnvelope);
		}
	});

	// O sucesso depende do Google; os testes unitários cobrem a leitura da resposta do provedor.
	test("sem chave do provedor, devolvem 503 em vez de chamar a rede", async () => {
		for (const perfil of ["administrador", "gerente", "corretor"] as const) {
			const resposta = await como(perfil).post("/api/enderecos/sugestoes", corpo);
			expect(resposta.status, perfil).toBe(503);
			parsed(resposta, failureEnvelope);
		}
	});
});
