import assert from "node:assert/strict";

import { test } from "vitest";

import { COOKIE_DENSIDADE, cookieDaDensidade, densidadeDoCookie } from "../lib/densidade";

test("lê a densidade gravada no cookie", () => {
	assert.equal(densidadeDoCookie("confortavel"), "confortavel");
	assert.equal(densidadeDoCookie("compacta"), "compacta");
});

test("sem cookie, ou com um valor desconhecido, a densidade é a confortável", () => {
	assert.equal(densidadeDoCookie(undefined), "confortavel");
	assert.equal(densidadeDoCookie(""), "confortavel");
	assert.equal(densidadeDoCookie("apertada"), "confortavel");
	assert.equal(densidadeDoCookie("COMPACTA"), "confortavel");
});

test("o cookie da densidade vale para o site inteiro por um ano, sem ir a outros sites", () => {
	assert.equal(COOKIE_DENSIDADE, "densidade");
	assert.equal(
		cookieDaDensidade("compacta"),
		"densidade=compacta; Path=/; Max-Age=31536000; SameSite=Lax",
	);
});
