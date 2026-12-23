import assert from "node:assert/strict";

import { test } from "vitest";

import { COOKIE_TEMA, cookieDoTema, temaDoCookie } from "../lib/tema";

test("lê o tema gravado no cookie", () => {
	assert.equal(temaDoCookie("claro"), "claro");
	assert.equal(temaDoCookie("escuro"), "escuro");
	assert.equal(temaDoCookie("sistema"), "sistema");
});

test("sem cookie, ou com um valor desconhecido, segue o sistema", () => {
	assert.equal(temaDoCookie(undefined), "sistema");
	assert.equal(temaDoCookie(""), "sistema");
	assert.equal(temaDoCookie("roxo"), "sistema");
	assert.equal(temaDoCookie("ESCURO"), "sistema");
});

test("o cookie vale para o site inteiro por um ano, sem ir a outros sites", () => {
	assert.equal(COOKIE_TEMA, "tema");
	assert.equal(cookieDoTema("escuro"), "tema=escuro; Path=/; Max-Age=31536000; SameSite=Lax");
});
