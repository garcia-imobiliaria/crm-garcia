import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { cifrarToken, decifrarToken } from "../../src/cadastro/tokenCifrado";

const TOKEN = "abcDEF_-0123456789abcDEF_-0123456789abcDEF_";

beforeEach(() => {
	vi.stubEnv("JWT_SECRET", "segredo-de-teste-com-mais-de-32-bytes!!");
});
afterEach(() => {
	vi.unstubAllEnvs();
});

test("o token cifrado volta inteiro, não aparece no texto e muda a cada vez", () => {
	const cifrado = cifrarToken(TOKEN);
	expect(cifrado).not.toContain(TOKEN);
	expect(cifrarToken(TOKEN)).not.toBe(cifrado);
	expect(decifrarToken(cifrado)).toBe(TOKEN);
});

test("sem texto, com texto adulterado ou com outro segredo, não há token", () => {
	const cifrado = cifrarToken(TOKEN);
	expect(decifrarToken(null)).toBeNull();
	expect(decifrarToken("qualquer coisa")).toBeNull();
	const fim = cifrado.endsWith("A") ? "B" : "A";
	expect(decifrarToken(`${cifrado.slice(0, -5)}${fim}${cifrado.slice(-4)}`)).toBeNull();
	vi.stubEnv("JWT_SECRET", "outro-segredo-de-teste-com-mais-de-32-bytes");
	expect(decifrarToken(cifrado)).toBeNull();
});
