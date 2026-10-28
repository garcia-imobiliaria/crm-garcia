// Limite de tentativas de login por cliente atrás do proxy do painel. Em produção o Caddy grava o
// endereço do cliente em X-Forwarded-For; aqui o teste faz o papel do Caddy e envia o cabeçalho.
import { describe, expect, test } from "vitest";

import { failureEnvelope } from "@crm/shared";
import { buildUser, parsed } from "@crm/testing";

import { stack } from "../support/stack";

import type { StackResponse } from "@crm/testing";

/** Tentativas aceitas por cliente em `/api/login` antes do 429 (`usuarioRoutes.ts`). */
const LIMITE = 20;

/**
 * Tenta um login com senha errada, como um cliente que chega pelo Caddy.
 *
 * @param encaminhadoPara - Valor de X-Forwarded-For que chega ao painel.
 *
 * @returns A resposta do painel.
 */
function tentar(encaminhadoPara: string): Promise<StackResponse> {
	return stack.anonymous().request("POST", "/api/login", {
		body: { email: buildUser("corretor").email, senha: "Senha-errada-123" },
		headers: { "X-Forwarded-For": encaminhadoPara },
	});
}

/**
 * Esgota o limite de um cliente com tentativas simultâneas e confere que só o excedente é barrado.
 *
 * @param cliente - Endereço do cliente.
 */
async function esgotar(cliente: string): Promise<void> {
	const respostas = await Promise.all(Array.from({ length: LIMITE + 1 }, () => tentar(cliente)));
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([
		...Array<number>(LIMITE).fill(401),
		429,
	]);
}

describe("limite de login por cliente", () => {
	test("dois clientes atrás do proxy têm limites separados", async () => {
		await esgotar("203.0.113.10");

		const bloqueado = await tentar("203.0.113.10");
		expect(bloqueado.status).toBe(429);
		expect(bloqueado.headers.get("retry-after")).toMatch(/^\d+$/);
		parsed(bloqueado, failureEnvelope);

		expect((await tentar("203.0.113.20")).status).toBe(401);
	});

	test("forjar X-Forwarded-For não renova o limite do cliente", async () => {
		await esgotar("203.0.113.30");
		// O cliente envia um endereço inventado; o Caddy acrescenta o endereço real à direita.
		for (const forjado of ["198.51.100.7, 203.0.113.30", "203.0.113.99,203.0.113.30"])
			expect((await tentar(forjado)).status).toBe(429);
	});
});
