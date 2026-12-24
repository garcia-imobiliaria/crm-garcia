import assert from "node:assert/strict";

import { test } from "vitest";

import { contagemExibida } from "../lib/contagem";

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
