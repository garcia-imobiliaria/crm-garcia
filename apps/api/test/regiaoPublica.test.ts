import assert from "node:assert/strict";

import { test } from "vitest";

import { regiaoPublica } from "../src/services/regiaoPublica";

test("região pública agrupa endereços sem revelar o ponto original", () => {
	const a = regiaoPublica({ latitude: -7.1132, longitude: -34.8532 }),
		b = regiaoPublica({ latitude: -7.1156, longitude: -34.8545 });
	assert.deepEqual(a, b);
	assert.ok(a);
	assert.notEqual(a.lat, -7.1132);
	assert.notEqual(a.lng, -34.8532);
	assert.equal(a.raio, 900);
	for (const i of [{}, { latitude: null, longitude: 0 }, { latitude: 200, longitude: 0 }])
		assert.equal(regiaoPublica(i as Parameters<typeof regiaoPublica>[0]), null);
});
