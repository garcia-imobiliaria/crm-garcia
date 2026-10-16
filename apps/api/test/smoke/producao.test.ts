// Painel compilado com a configuração de produção: recusa iniciar sem API_URL ou APP_ORIGIN e
// emite o cookie de sessão com Secure. Requer `bun run build` antes.
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { emailTeste, SENHA_TESTE } from "@crm/testing";

import { subirAmbiente, subirPainel } from "../support/ambiente";

import type { Ambiente } from "../support/ambiente";

let ambiente: Ambiente;

beforeAll(async () => {
	ambiente = await subirAmbiente();
}, 180_000);

afterAll(async () => {
	await ambiente.encerrar();
});

/**
 * Ambiente de produção do painel, sem as variáveis que os testes por HTTP sobrescrevem.
 *
 * @param extra - Variáveis acrescentadas ou removidas (`undefined`).
 *
 * @returns O ambiente do processo do Next a partir da origem do painel.
 */
function producao(extra: Record<string, string | undefined> = {}) {
	return (base: string) => ({
		...process.env,
		NODE_ENV: "production",
		API_URL: ambiente.apiUrl,
		APP_ORIGIN: base,
		SESSION_COOKIE_SECURE: undefined,
		...extra,
	});
}

describe("painel em produção", () => {
	test.each(["API_URL", "APP_ORIGIN"])("não inicia sem %s", async (variavel) => {
		const inicio = subirPainel(producao({ [variavel]: undefined }));
		await expect(inicio).rejects.toThrow(
			new RegExp(`encerrou ao iniciar[\\s\\S]*O painel não pode iniciar[\\s\\S]*${variavel}`),
		);
	});

	test("emite o cookie de sessão com Secure", async () => {
		const painel = await subirPainel(producao());
		try {
			const resposta = await fetch(`${painel.base}/api/login`, {
				method: "POST",
				headers: { "Content-Type": "application/json", "Origin": painel.base },
				body: JSON.stringify({ email: emailTeste("corretor"), senha: SENHA_TESTE }),
			});
			expect(resposta.status).toBe(200);
			const cookie = resposta.headers.getSetCookie().join("\n");
			expect(cookie).toMatch(/crm_sessao=[^;]+;/);
			expect(cookie).toMatch(/;\s*Secure/i);
			expect(cookie).toMatch(/HttpOnly/i);
		} finally {
			await painel.encerrar();
		}
	});
});
