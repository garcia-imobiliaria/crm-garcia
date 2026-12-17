import assert from "node:assert/strict";

import { test } from "vitest";

import { formatarArea } from "../lib/formatacao";

test("formatarArea uses the pt-BR decimal comma and thousands dot", () => {
	assert.equal(formatarArea({ area_util: "474.94" }), "474,94");
	assert.equal(formatarArea({ area_util: 14714.97 }), "14.714,97");
});

test("formatarArea falls back to the total area, and is null without any", () => {
	assert.equal(formatarArea({ area_util: null, area_total: "1200" }), "1.200");
	assert.equal(formatarArea({ area_util: "", area_total: null }), null);
	assert.equal(formatarArea({}), null);
});
