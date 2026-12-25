import assert from "node:assert/strict";

import { test } from "vitest";

import { anunciosComparaveis, contagemExibida } from "../lib/contagem";

test("contagemExibida hides a count of zero, in the panel and on the site", () => {
	assert.equal(contagemExibida(0, "traco"), null);
	assert.equal(contagemExibida(0, "oculta"), null);
});

test("contagemExibida shows a missing count as a dash in the panel and hides it on the site", () => {
	for (const ausente of [null, undefined]) {
		assert.equal(contagemExibida(ausente, "traco"), "—");
		assert.equal(contagemExibida(ausente, "oculta"), null);
	}
});

test("contagemExibida keeps a positive count", () => {
	assert.equal(contagemExibida(1, "traco"), 1);
	assert.equal(contagemExibida(3, "oculta"), 3);
});

test("anunciosComparaveis agrees with the count, and a missing count is none", () => {
	assert.equal(anunciosComparaveis(1), "1 anúncio comparável");
	assert.equal(anunciosComparaveis(2), "2 anúncios comparáveis");
	assert.equal(anunciosComparaveis(0), "0 anúncios comparáveis");
	assert.equal(anunciosComparaveis(undefined), "0 anúncios comparáveis");
});
