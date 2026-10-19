import { afterEach, describe, expect, test } from "vitest";

import email from "../src/services/email";

const VARIAVEIS = [
	"SMTP_HOST",
	"SMTP_PORT",
	"SMTP_USER",
	"SMTP_PASS",
	"SMTP_FROM",
	"SMTP_INSECURE_LOCAL",
	"WEB_APP_URL",
] as const;
const original = Object.fromEntries(VARIAVEIS.map((nome) => [nome, process.env[nome]]));

/**
 * Replaces the mail environment for one test.
 *
 * @param valores - Variables to set; the ones left out are removed.
 */
function configurar(valores: Partial<Record<(typeof VARIAVEIS)[number], string>>) {
	for (const nome of VARIAVEIS) {
		const valor = valores[nome];
		if (valor === undefined) Reflect.deleteProperty(process.env, nome);
		else process.env[nome] = valor;
	}
}

afterEach(() => {
	for (const nome of VARIAVEIS) {
		const valor = original[nome];
		if (valor === undefined) Reflect.deleteProperty(process.env, nome);
		else process.env[nome] = valor;
	}
});

const BASE = {
	SMTP_FROM: "crm@example.com",
	WEB_APP_URL: "http://localhost:3000",
};

describe("email.configurado", () => {
	test("exige usuário e senha no modo normal", () => {
		configurar({ ...BASE, SMTP_HOST: "smtp.example.com", SMTP_PORT: "587" });
		expect(email.configurado()).toBe(false);
		configurar({
			...BASE,
			SMTP_HOST: "smtp.example.com",
			SMTP_PORT: "587",
			SMTP_USER: "u",
			SMTP_PASS: "p",
		});
		expect(email.configurado()).toBe(true);
	});

	test("rejeita portas fora de 465 e 587 no modo normal", () => {
		configurar({
			...BASE,
			SMTP_HOST: "smtp.example.com",
			SMTP_PORT: "25",
			SMTP_USER: "u",
			SMTP_PASS: "p",
		});
		expect(email.configurado()).toBe(false);
	});

	test("aceita SMTP local sem credenciais quando habilitado", () => {
		configurar({
			...BASE,
			SMTP_HOST: "127.0.0.1",
			SMTP_PORT: "1025",
			SMTP_INSECURE_LOCAL: "true",
		});
		expect(email.configurado()).toBe(true);
	});

	test("ignora SMTP_INSECURE_LOCAL para hosts que não são locais", () => {
		configurar({
			...BASE,
			SMTP_HOST: "smtp.example.com",
			SMTP_PORT: "1025",
			SMTP_INSECURE_LOCAL: "true",
		});
		expect(email.configurado()).toBe(false);
	});

	test("continua exigindo remetente válido e URL segura no modo local", () => {
		const local = { SMTP_HOST: "localhost", SMTP_PORT: "1025", SMTP_INSECURE_LOCAL: "true" };
		configurar({ ...local, SMTP_FROM: "invalido", WEB_APP_URL: "http://localhost:3000" });
		expect(email.configurado()).toBe(false);
		configurar({
			...local,
			SMTP_FROM: "crm@example.com",
			WEB_APP_URL: "http://painel.example.com",
		});
		expect(email.configurado()).toBe(false);
	});
});
